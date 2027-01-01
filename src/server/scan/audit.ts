import { z } from "zod";
import { generateObject } from "@/server/ai/model";
import type { Severity } from "@/server/review/risk";
import { redactSecrets } from "./secrets";
import {
  companionGuides,
  reviewInstructions,
  selectCompanions,
  verifyInstructions,
} from "./skills";
import type { DraftFinding, SourceFile } from "./types";

const severity = z.enum(["critical", "high", "medium", "low"]);

const AuditSchema = z.object({
  findings: z.array(
    z.object({
      title: z.string(),
      severity,
      confidence: z.enum(["high", "medium", "low"]),
      category: z.string(),
      cwe: z.string().nullable(),
      owasp: z.enum(["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A08", "A09", "A10"]),
      file: z.string(),
      line: z.number().int(),
      attacker: z.string(),
      path: z.string(),
      missing_control: z.string(),
      impact: z.string(),
      fix: z.string(),
      holds_if: z.string().nullable(),
    }),
  ),
  needs: z.array(z.string()),
});

const VerifySchema = z.object({
  verdicts: z.array(
    z.object({
      id: z.string(),
      input_controller: z.string(),
      before: z.string(),
      gain: z.string(),
      blast_radius: z.enum(["other-tenants", "other-users", "own", "none"]),
      preconditions: z.string(),
      verdict: z.enum(["confirmed", "primitive", "refuted", "not-security", "unclear"]),
      severity,
      would_need: z.string().nullable(),
      reason: z.string(),
      evidence: z.string(),
    }),
  ),
});

export type Candidate = z.infer<typeof AuditSchema>["findings"][number];
export type Verdict = z.infer<typeof VerifySchema>["verdicts"][number];

const MAX_NEEDS = 6;
const MAX_REPO_PATHS = 500;

function renderFiles(files: SourceFile[]) {
  return files
    .map((file) => {
      const body = redactSecrets(file)
        .split("\n")
        .map((line, i) => `${i + 1}: ${line}`)
        .join("\n");
      return `### File: ${file.path}\n${body}`;
    })
    .join("\n\n");
}

export async function auditBatch(
  files: SourceFile[],
  repo: { name: string; paths: string[] },
) {
  const guides = companionGuides(selectCompanions(files));
  const prompt = [
    guides && `## Extra attack classes for this unit\n\n${guides}`,
    "=== REVIEW DATA ===",
    `Repository: ${repo.name}`,
    `## Paths in the repository\n${repo.paths.slice(0, MAX_REPO_PATHS).join("\n")}`,
    `## Files of this unit\n\n${renderFiles(files)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const output = await generateObject({
    instructions: reviewInstructions(),
    prompt,
    schema: AuditSchema,
  });

  const lineCounts = new Map(
    files.map((f) => [f.path, f.content.split("\n").length]),
  );
  const known = new Set(repo.paths);
  return {
    candidates: output.findings.filter((f) => {
      const lines = lineCounts.get(f.file);
      return lines !== undefined && f.line >= 1 && f.line <= lines;
    }),
    needs: [...new Set(output.needs)]
      .filter((p) => known.has(p) && !lineCounts.has(p))
      .slice(0, MAX_NEEDS),
  };
}

export async function verifyCandidates(
  candidates: Candidate[],
  files: SourceFile[],
  extra: SourceFile[],
) {
  const claims = candidates.map((c, i) => ({ id: `F-${i + 1}`, ...c }));
  const { verdicts } = await generateObject({
    instructions: verifyInstructions(),
    prompt: [
      "=== REVIEW DATA ===",
      `## Findings to check\n\n${JSON.stringify(claims, null, 2)}`,
      `## Files of the unit\n\n${renderFiles(files)}`,
      extra.length ? `## Extra files\n\n${renderFiles(extra)}` : "",
    ].join("\n\n"),
    schema: VerifySchema,
  });
  return verdicts;
}

export function applyVerdicts(candidates: Candidate[], verdicts: Verdict[] | null) {
  const byId = new Map(verdicts?.map((v) => [v.id, v]));
  const findings: DraftFinding[] = [];
  let rejected = 0;

  candidates.forEach((candidate, i) => {
    const verdict = byId.get(`F-${i + 1}`);
    if (verdict?.verdict === "refuted" || verdict?.verdict === "not-security") {
      rejected++;
      return;
    }

    const condition =
      (verdict?.verdict === "primitive" && verdict.would_need) ||
      (verdict?.verdict === "unclear" && verdict.reason) ||
      candidate.holds_if;
    findings.push({
      source: "CODE",
      severity: (verdict?.severity ?? candidate.severity).toUpperCase() as Severity,
      verdict: !verdict
        ? "UNREVIEWED"
        : verdict.verdict === "confirmed" && !candidate.holds_if
          ? "CONFIRMED"
          : "NEEDS_VALIDATION",
      category: candidate.category,
      owasp: candidate.owasp,
      cwe: candidate.cwe,
      title: candidate.title,
      description: `${candidate.missing_control}\n\nAttacker: ${candidate.attacker}`,
      impact: candidate.impact,
      recommendation: candidate.fix,
      filePath: candidate.file,
      line: candidate.line,
      trace: candidate.path,
      condition: condition || null,
      references: [],
    });
  });
  return { findings, rejected };
}
