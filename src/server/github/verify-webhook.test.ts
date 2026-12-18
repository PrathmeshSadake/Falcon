import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyGithubSignature } from "./verify-webhook";

const secret = "test-secret";
const sign = (body: string) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

describe("verifyGithubSignature", () => {
  it("accepts a signature made with the secret", () => {
    expect(verifyGithubSignature("{}", sign("{}"), secret)).toBe(true);
  });

  it("rejects a changed body, a bad header and a missing header", () => {
    expect(verifyGithubSignature("{ }", sign("{}"), secret)).toBe(false);
    expect(verifyGithubSignature("{}", "sha256=nope", secret)).toBe(false);
    expect(verifyGithubSignature("{}", null, secret)).toBe(false);
  });
});
