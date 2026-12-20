import { describe, expect, it } from "vitest";
import { computeRiskScore, riskLevel } from "./risk";

const file = (filename: string, additions = 0) => ({ filename, additions, deletions: 0 });

describe("computeRiskScore", () => {
  it("is zero for an empty change", () => {
    expect(computeRiskScore([], [])).toBe(0);
  });

  it("adds size, sensitive files and issues", () => {
    expect(
      computeRiskScore([file("src/auth.ts", 40)], [{ severity: "HIGH" }]),
    ).toBe(2 + 10 + 12);
  });

  it("never goes above 100", () => {
    const files = Array.from({ length: 9 }, (_, i) => file(`auth/${i}.ts`, 900));
    const issues = Array.from({ length: 9 }, () => ({ severity: "CRITICAL" as const }));
    expect(computeRiskScore(files, issues)).toBe(100);
  });
});

describe("riskLevel", () => {
  it.each([[0, "low"], [40, "medium"], [70, "high"]])("maps %i to %s", (score, level) => {
    expect(riskLevel(score)).toBe(level);
  });
});
