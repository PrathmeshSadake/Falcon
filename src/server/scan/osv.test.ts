import { describe, expect, it } from "vitest";
import { dependencyFinding } from "./osv";

const dep = { ecosystem: "npm", name: "lodash", version: "4.17.15", file: "package-lock.json" };
const affected = [
  { package: { name: "lodash", ecosystem: "npm" }, ranges: [{ events: [{ fixed: "4.17.21" }] }] },
];

describe("dependencyFinding", () => {
  it("merges aliases and keeps the highest severity", () => {
    const finding = dependencyFinding(dep, [
      { id: "OTHER-1", aliases: ["CVE-1"], summary: "same defect" },
      { id: "GHSA-1", aliases: ["CVE-1"], summary: "one", affected, database_specific: { severity: "MODERATE" } },
      { id: "GHSA-2", aliases: ["CVE-2"], summary: "two", affected, database_specific: { severity: "HIGH" } },
    ]);
    expect(finding?.severity).toBe("HIGH");
    expect(finding?.title).toContain("2 known vulnerabilities");
    expect(finding?.description).toContain("CVE-1: one (fixed in 4.17.21)");
    expect(finding?.references).toHaveLength(2);
  });

  it("ignores withdrawn advisories and leaves unknown severity empty", () => {
    expect(dependencyFinding(dep, [{ id: "X", withdrawn: "2024" }])).toBeNull();
    expect(dependencyFinding(dep, [{ id: "X", summary: "s" }])?.severity).toBeNull();
  });
});
