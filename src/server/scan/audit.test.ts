import { describe, expect, it } from "vitest";
import { applyVerdicts, type Candidate, type Verdict } from "./audit";

const candidate: Candidate = {
  title: "t",
  severity: "high",
  confidence: "high",
  category: "idor",
  cwe: "CWE-639",
  owasp: "A01",
  file: "a.ts",
  line: 1,
  attacker: "user",
  path: "a.ts:1",
  missing_control: "owner check",
  impact: "reads data",
  fix: "add the check",
  holds_if: null,
};
const verdict = (id: string, value: Verdict["verdict"], severity: Verdict["severity"] = "medium"): Verdict => ({
  id,
  input_controller: "",
  before: "",
  gain: "",
  blast_radius: "other-users",
  preconditions: "none",
  verdict: value,
  severity,
  would_need: null,
  reason: "because",
  evidence: "a.ts:1",
});

describe("applyVerdicts", () => {
  it("drops refuted findings and takes the second severity", () => {
    const { findings, rejected } = applyVerdicts(
      [candidate, candidate, candidate],
      [verdict("F-1", "confirmed"), verdict("F-2", "refuted"), verdict("F-3", "unclear")],
    );
    expect(rejected).toBe(1);
    expect(findings.map((f) => [f.verdict, f.severity, f.condition])).toEqual([
      ["CONFIRMED", "MEDIUM", null],
      ["NEEDS_VALIDATION", "MEDIUM", "because"],
    ]);
  });

  it("marks findings as unreviewed when the second review failed", () => {
    expect(applyVerdicts([candidate], null).findings[0]).toMatchObject({
      verdict: "UNREVIEWED",
      severity: "HIGH",
    });
  });
});
