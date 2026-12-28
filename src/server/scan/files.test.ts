import { describe, expect, it } from "vitest";
import { batchFiles, selectFiles } from "./files";

const ref = (path: string, size = 100) => ({ path, size, sha: path });

describe("selectFiles", () => {
  it("skips dependencies and builds, and puts risky files first", () => {
    const { audit, sourceTotal } = selectFiles(
      [
        ref("node_modules/a/index.js"),
        ref("dist/app.js"),
        ref("src/button.tsx"),
        ref("src/api/auth/route.ts"),
        ref("tests/auth.test.ts"),
      ],
      2,
    );
    expect(audit.map((f) => f.path)).toEqual(["src/api/auth/route.ts", "src/button.tsx"]);
    expect(sourceTotal).toBe(3);
  });

  it("separates lockfiles, env files and unsupported manifests", () => {
    const result = selectFiles([ref("bun.lock"), ref(".env"), ref("pom.xml")], 10);
    expect(result.lockfiles.map((f) => f.path)).toEqual(["bun.lock"]);
    expect(result.secrets.map((f) => f.path)).toContain(".env");
    expect(result.secrets.map((f) => f.path)).not.toContain("bun.lock");
    expect(result.unsupportedManifests).toEqual(["pom.xml"]);
  });
});

describe("batchFiles", () => {
  it("respects the size limit and keeps every file", () => {
    const batches = batchFiles([ref("a", 60), ref("b", 60), ref("c", 500), ref("d", 10)], 100);
    expect(batches.map((b) => b.map((f) => f.path))).toEqual([["a"], ["b"], ["c"], ["d"]]);
  });
});
