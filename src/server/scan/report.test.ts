import { describe, expect, it } from "vitest";
import { buildReport, summarize, uniqueFindings } from "./report";
import type { DraftFinding } from "./types";

const finding = (over: Partial<DraftFinding>): DraftFinding => ({
  source: "CODE",
  severity: "LOW",
  verdict: "CONFIRMED",
  category: "xss",
  owasp: "A05",
  cwe: "CWE-79",
  title: "Title",
  description: "Text",
  impact: null,
  recommendation: "Fix it",
  filePath: "a.ts",
  line: 3,
  trace: null,
  condition: null,
  references: [],
  ...over,
});

describe("report", () => {
  it("lists findings by level with a tag", () => {
    const findings = [finding({}), finding({ severity: "CRITICAL", title: "Worst | one" })];
    const report = buildReport({
      repository: "o/r",
      branch: "main",
      commitSha: "abc",
      scannedAt: new Date(0),
      summary: summarize(findings, []),
      findings,
      coverage: [{ scanner: "Secrets", state: "clean", detail: "ok" }],
    });
    expect(report).toContain("2 issues found: 1 critical, 1 low.");
    expect(report).toContain("### 1. [CRITICAL] Worst | one");
    expect(report).toContain("| CRITICAL | Worst \\| one | `a.ts:3` |");
    expect(report).toContain("| Secrets | clean | ok |");
  });

  it("mentions gaps when nothing was found", () => {
    const coverage = [{ scanner: "Code audit", state: "inconclusive" as const, detail: "" }];
    expect(summarize([], coverage)).toContain("did not cover everything");
  });

  it("removes duplicates at the same place", () => {
    expect(uniqueFindings([finding({}), finding({ title: "Other" }), finding({ line: 9 })])).toHaveLength(2);
  });
});
