import type { Severity } from "@/server/review/risk";
import type { CoverageEntry, DraftFinding } from "./types";

const ORDER: (Severity | null)[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", null];
const VERDICTS = {
  CONFIRMED: "Confirmed",
  NEEDS_VALIDATION: "Needs validation",
  UNREVIEWED: "Not verified",
};
const SOURCES = {
  CODE: "Code",
  DEPENDENCY: "Dependency",
  SECRET: "Secret",
};

const label = (severity: Severity | null) => severity ?? "UNRATED";
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function sortFindings<T extends { severity: Severity | null; filePath: string }>(
  findings: T[],
) {
  return [...findings].sort(
    (a, b) =>
      ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) ||
      a.filePath.localeCompare(b.filePath),
  );
}

export function uniqueFindings(findings: DraftFinding[]) {
  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = [f.source, f.category, f.filePath, f.line ?? f.title].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function summarize(findings: DraftFinding[], coverage: CoverageEntry[]) {
  const gaps = coverage.filter(
    (c) => c.state === "failed" || c.state === "inconclusive",
  ).length;
  const note = gaps ? " Some checks did not cover everything, see coverage." : "";
  if (!findings.length) {
    return `No issues found in the files that were checked.${note}`;
  }

  const counts = ORDER.flatMap((severity) => {
    const count = findings.filter((f) => f.severity === severity).length;
    return count ? [`${count} ${label(severity).toLowerCase()}`] : [];
  });
  const noun = findings.length === 1 ? "issue" : "issues";
  return `${findings.length} ${noun} found: ${counts.join(", ")}.${note}`;
}

export function buildReport(opts: {
  repository: string;
  branch: string;
  commitSha: string;
  scannedAt: Date;
  summary: string;
  findings: DraftFinding[];
  coverage: CoverageEntry[];
}) {
  const findings = sortFindings(opts.findings);
  const out = [
    `# Security scan: ${opts.repository}`,
    "",
    `- Branch: \`${opts.branch}\``,
    `- Commit: \`${opts.commitSha}\``,
    `- Scanned: ${opts.scannedAt.toISOString()}`,
    "",
    "## Summary",
    "",
    opts.summary,
    "",
  ];

  if (findings.length) {
    out.push("| Level | Finding | Location |", "| --- | --- | --- |");
    for (const f of findings) {
      const where = f.line ? `${f.filePath}:${f.line}` : f.filePath;
      out.push(`| ${label(f.severity)} | ${cell(f.title)} | \`${cell(where)}\` |`);
    }
    out.push("", "## Findings", "");
  }

  findings.forEach((f, i) => {
    const where = f.line ? `${f.filePath}:${f.line}` : f.filePath;
    out.push(
      `### ${i + 1}. [${label(f.severity)}] ${f.title}`,
      "",
      `- Location: \`${where}\``,
      `- Type: ${SOURCES[f.source]}, ${f.category}`,
      `- Status: ${VERDICTS[f.verdict]}`,
    );
    const ids = [f.owasp && `OWASP ${f.owasp}:2025`, f.cwe].filter(Boolean);
    if (ids.length) out.push(`- Reference: ${ids.join(", ")}`);
    out.push("", f.description.replace(/\n(?!\n)/g, "\n\n").replace(/\n{3,}/g, "\n\n"), "");
    if (f.trace) out.push(`**Path:** ${f.trace}`, "");
    if (f.impact) out.push(`**Impact:** ${f.impact}`, "");
    if (f.condition) out.push(`**Depends on:** ${f.condition}`, "");
    out.push(`**Fix:** ${f.recommendation}`, "");
    if (f.references.length) {
      out.push(...f.references.map((url) => `- ${url}`), "");
    }
  });

  out.push("## Coverage", "", "| Check | Result | Detail |", "| --- | --- | --- |");
  for (const c of opts.coverage) {
    out.push(`| ${c.scanner} | ${c.state} | ${cell(c.detail)} |`);
  }
  out.push(
    "",
    "This scan reads code and does not run it. A clean result covers only the checks listed above.",
    "",
  );
  return out.join("\n");
}
