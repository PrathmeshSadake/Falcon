import type { Prisma } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { githubFor } from "@/server/github/client";
import {
  applyVerdicts,
  auditBatch,
  verifyCandidates,
  type Verdict,
} from "@/server/scan/audit";
import { batchFiles, selectFiles } from "@/server/scan/files";
import { parseLockfile, type Dependency } from "@/server/scan/lockfiles";
import { auditDependencies } from "@/server/scan/osv";
import { buildReport, summarize, uniqueFindings } from "@/server/scan/report";
import { findSecrets } from "@/server/scan/secrets";
import { fetchFiles, fetchTree } from "@/server/scan/source";
import type { CoverageEntry, DraftFinding, FileRef } from "@/server/scan/types";
import { inngest } from "../client";

type ScanEvent = { scanId: string; repositoryId: string };

const MAX_REPO_PATHS = 500;

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

export const scanRepository = inngest.createFunction(
  {
    id: "scan-repository",
    triggers: { event: "repo/scan.requested" },
    retries: 2,
    concurrency: [{ limit: 5 }],
    onFailure: async ({ event, error }) => {
      const { scanId } = event.data.event.data as ScanEvent;
      await prisma.scan.updateMany({
        where: { id: scanId },
        data: {
          status: "FAILED",
          stage: null,
          error: error.message.slice(0, 1000),
          completedAt: new Date(),
        },
      });
    },
  },
  async ({ event, step }) => {
    const { scanId } = event.data as ScanEvent;

    // Step results are stored by Inngest: plain JSON only, no tokens or file contents.
    const target = await step.run("start-scan", async () => {
      const scan = await prisma.scan.update({
        where: { id: scanId },
        data: { status: "RUNNING", stage: "Reading the repository", startedAt: new Date() },
        include: { repository: true },
      });
      return {
        userId: scan.repository.userId,
        owner: scan.repository.owner,
        repo: scan.repository.name,
      };
    });
    const ref = { owner: target.owner, repo: target.repo };
    const name = `${target.owner}/${target.repo}`;

    const plan = await step.run("plan-scan", async () => {
      const tree = await fetchTree(await githubFor(target.userId), ref);
      const { audit, ...selected } = selectFiles(tree.files, env.SCAN_MAX_FILES);
      const batches = batchFiles(audit);
      const auditPaths = new Set(audit.map((f) => f.path));
      const context: FileRef[] = [
        ...audit,
        ...selected.secrets.filter((f) => !auditPaths.has(f.path)),
      ].slice(0, MAX_REPO_PATHS);

      await prisma.scan.update({
        where: { id: scanId },
        data: {
          branch: tree.branch,
          commitSha: tree.commitSha,
          filesTotal: selected.sourceTotal,
          batchesTotal: batches.length,
          batchesDone: 0,
          stage: "Checking dependencies and secrets",
        },
      });
      return {
        ...selected,
        branch: tree.branch,
        commitSha: tree.commitSha,
        truncated: tree.truncated,
        batches,
        context,
      };
    });

    const coverage: CoverageEntry[] = [];
    const findings: DraftFinding[] = [];

    const dependencies = step
      .run("check-dependencies", async () => {
        const files = await fetchFiles(await githubFor(target.userId), ref, plan.lockfiles);
        const deps: Dependency[] = [];
        const unreadable: string[] = [];
        for (const file of files) {
          try {
            deps.push(...parseLockfile(file));
          } catch {
            unreadable.push(file.path);
          }
        }
        return {
          checked: deps.length,
          unreadable,
          findings: await auditDependencies(deps),
        };
      })
      .catch((error: unknown) => ({ error: messageOf(error) }));

    const secrets = step
      .run("check-secrets", async () => {
        const files = await fetchFiles(await githubFor(target.userId), ref, plan.secrets);
        return { checked: files.length, findings: files.flatMap(findSecrets) };
      })
      .catch((error: unknown) => ({ error: messageOf(error) }));

    const audits = plan.batches.map(async (batch, i) => {
      try {
        const { candidates, needs } = await step.run(`audit-code-${i}`, async () => {
          await prisma.scan.update({
            where: { id: scanId },
            data: { stage: "Auditing the code" },
          });
          const files = await fetchFiles(await githubFor(target.userId), ref, batch);
          const result = files.length
            ? await auditBatch(files, { name, paths: plan.context.map((f) => f.path) })
            : { candidates: [], needs: [] };
          if (!result.candidates.length) {
            await prisma.scan.update({
              where: { id: scanId },
              data: { batchesDone: { increment: 1 } },
            });
          }
          return result;
        });
        if (!candidates.length) return { files: batch.length, findings: [], rejected: 0 };

        const verdicts: Verdict[] | null = await step
          .run(`verify-findings-${i}`, async () => {
            const gh = await githubFor(target.userId);
            const [files, extra] = await Promise.all([
              fetchFiles(gh, ref, batch),
              fetchFiles(gh, ref, plan.context.filter((f) => needs.includes(f.path))),
            ]);
            const result = await verifyCandidates(candidates, files, extra);
            await prisma.scan.update({
              where: { id: scanId },
              data: { batchesDone: { increment: 1 } },
            });
            return result;
          })
          .catch(() => null);
        return { files: batch.length, ...applyVerdicts(candidates, verdicts) };
      } catch (error) {
        return { files: batch.length, error: messageOf(error) };
      }
    });

    const [dependencyResult, secretResult, ...auditResults] = await Promise.all([
      dependencies,
      secrets,
      ...audits,
    ]);

    const succeeded = auditResults.filter((r) => r.error === undefined);
    const failed = auditResults.filter((r) => r.error !== undefined);
    const filesAudited = succeeded.reduce((sum, r) => sum + r.files, 0);
    const rejected = succeeded.reduce((sum, r) => sum + r.rejected, 0);
    const codeFindings = succeeded.flatMap((r) => r.findings);
    findings.push(...codeFindings);

    const auditDetail = [
      `${filesAudited} of ${plan.sourceTotal} source files reviewed.`,
      rejected ? `The second review rejected ${rejected}.` : "",
      plan.truncated ? "GitHub returned a partial file list." : "",
      failed.length ? `${failed.length} of ${auditResults.length} batches failed: ${failed[0].error}` : "",
    ];
    const auditFailed = auditResults.length > 0 && succeeded.length === 0;
    coverage.push({
      scanner: "Code audit",
      state: auditFailed
        ? "failed"
        : plan.sourceTotal === 0
          ? "skipped"
          : filesAudited < plan.sourceTotal || plan.truncated
            ? "inconclusive"
            : codeFindings.length
              ? "findings"
              : "clean",
      detail: auditDetail.filter(Boolean).join(" "),
    });

    if ("error" in dependencyResult) {
      coverage.push({ scanner: "Dependencies", state: "failed", detail: dependencyResult.error });
    } else {
      findings.push(...dependencyResult.findings);
      const missed = [...dependencyResult.unreadable, ...plan.unsupportedManifests];
      const skippedLockfiles = plan.lockfilesTotal - plan.lockfiles.length;
      coverage.push({
        scanner: "Dependencies",
        state:
          plan.lockfiles.length === 0 && missed.length === 0
            ? "skipped"
            : missed.length || skippedLockfiles || dependencyResult.checked === 0
              ? "inconclusive"
              : dependencyResult.findings.length
                ? "findings"
                : "clean",
        detail: [
          plan.lockfiles.length
            ? `Pinned packages checked against OSV: ${dependencyResult.checked}. Lockfiles read: ${plan.lockfiles.length}.`
            : "No supported lockfile found.",
          skippedLockfiles ? `${skippedLockfiles} lockfiles over the limit were skipped.` : "",
          missed.length ? `Not covered: ${missed.slice(0, 10).join(", ")}.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
    }

    if ("error" in secretResult) {
      coverage.push({ scanner: "Secrets", state: "failed", detail: secretResult.error });
    } else {
      findings.push(...secretResult.findings);
      coverage.push({
        scanner: "Secrets",
        state:
          plan.secrets.length < plan.secretsTotal
            ? "inconclusive"
            : secretResult.findings.length
              ? "findings"
              : "clean",
        detail: `${secretResult.checked} of ${plan.secretsTotal} text files checked. Git history was not checked.`,
      });
    }

    return step.run("save-results", async () => {
      const unique = uniqueFindings(findings);
      const summary = summarize(unique, coverage);
      const completedAt = new Date();
      const reportMarkdown = buildReport({
        repository: name,
        branch: plan.branch,
        commitSha: plan.commitSha,
        scannedAt: completedAt,
        summary,
        findings: unique,
        coverage,
      });

      await prisma.$transaction([
        prisma.scan_finding.deleteMany({ where: { scanId } }),
        prisma.scan_finding.createMany({
          data: unique.map((finding) => ({ scanId, ...finding })),
        }),
        prisma.scan.update({
          where: { id: scanId },
          data: {
            status: auditFailed ? "FAILED" : "COMPLETED",
            error: auditFailed ? `The code audit failed: ${failed[0].error}` : null,
            stage: null,
            summary,
            reportMarkdown,
            coverage: coverage as Prisma.InputJsonValue,
            filesAudited,
            completedAt,
          },
        }),
      ]);
      return { scanId, findings: unique.length };
    });
  },
);
