import { describe, expect, it } from "vitest";
import { findSecrets, redactSecrets } from "./secrets";

const awsKey = ["AKIA", "QWERTYUIOPASDFGH"].join("");
const password = ["q9Zx7Lm2", "Vt4Rk8Wp"].join("");

describe("findSecrets", () => {
  it("reports the line and never the value", () => {
    const [finding] = findSecrets({ path: "src/a.ts", content: `\nconst k = "${awsKey}"` });
    expect(finding).toMatchObject({ line: 2, severity: "HIGH", cwe: "CWE-798" });
    expect(JSON.stringify(finding)).not.toContain(awsKey);
  });

  it("finds hardcoded credentials and ignores placeholders", () => {
    const scan = (content: string) => findSecrets({ path: "src/a.ts", content }).length;
    expect(scan(`password = "${password}"`)).toBe(1);
    expect(scan(`password = "your-password-goes-here"`)).toBe(0);
    expect(scan(`secret: "\${process.env.APP_SECRET}"`)).toBe(0);
    expect(scan("postgres://app:app@localhost:5432/db")).toBe(0);
  });
});

describe("redactSecrets", () => {
  it("removes known secrets and keeps the line count", () => {
    const content = `a\nkey = "${awsKey}"\npassword: "${password}"\nb`;
    const result = redactSecrets({ path: "src/a.ts", content });
    expect(result).not.toContain(awsKey);
    expect(result).not.toContain(password);
    expect(result.split("\n")).toHaveLength(4);
  });

  it("removes every value from an env file", () => {
    expect(redactSecrets({ path: ".env", content: "A=1\nexport B=two" })).toBe(
      "A=[REDACTED]\nexport B=[REDACTED]",
    );
  });
});
