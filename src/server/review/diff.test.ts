import { describe, expect, it } from "vitest";
import { parsePatch, patchForAI } from "./diff";

describe("patchForAI", () => {
  it("numbers added lines from the hunk header", () => {
    const { text, commentable } = patchForAI("@@ -1,2 +10,3 @@\n a\n-b\n+c\n+d");
    expect([...commentable]).toEqual([11, 12]);
    expect(text).toContain("  11 +c");
  });

  it("restarts numbering at each hunk", () => {
    const { commentable } = patchForAI("@@ -1 +1 @@\n+a\n@@ -9 +20 @@\n+b");
    expect([...commentable]).toEqual([1, 20]);
  });
});

describe("parsePatch", () => {
  it("skips the missing newline marker", () => {
    const rows = parsePatch("@@ -1 +1 @@\n+a\n\\ No newline at end of file");
    expect(rows.map((r) => r.type)).toEqual(["hunk", "add"]);
  });
});
