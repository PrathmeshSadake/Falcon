import { describe, expect, it } from "vitest";
import { parseLockfile } from "./lockfiles";

const parse = (path: string, content: string) =>
  parseLockfile({ path, content }).map((d) => `${d.ecosystem}:${d.name}@${d.version}`);

describe("parseLockfile", () => {
  it("reads package-lock.json and skips private registries", () => {
    const lock = {
      packages: {
        "": { version: "1.0.0" },
        "node_modules/a/node_modules/@s/b": {
          version: "2.0.0",
          resolved: "https://registry.npmjs.org/@s/b/-/b-2.0.0.tgz",
        },
        "node_modules/internal": {
          version: "1.0.0",
          resolved: "https://npm.corp.test/internal.tgz",
        },
      },
    };
    expect(parse("package-lock.json", JSON.stringify(lock))).toEqual(["npm:@s/b@2.0.0"]);
  });

  it("reads yarn.lock, classic and berry", () => {
    expect(
      parse(
        "yarn.lock",
        `# yarn lockfile v1\n\n"@s/a@^1.0.0", "@s/a@^1.1.0":\n  version "1.2.0"\n  resolved "https://registry.yarnpkg.com/@s/a/-/a-1.2.0.tgz#x"\n`,
      ),
    ).toEqual(["npm:@s/a@1.2.0"]);
    expect(
      parse("yarn.lock", `"b@npm:^3.0.0":\n  version: 3.1.0\n  resolution: "b@npm:3.1.0"\n`),
    ).toEqual(["npm:b@3.1.0"]);
  });

  it("reads pnpm-lock.yaml and bun.lock", () => {
    expect(
      parse(
        "pnpm-lock.yaml",
        `lockfileVersion: '9.0'\n\npackages:\n\n  '@s/a@1.0.0':\n    resolution: {integrity: x}\n\n  b@2.0.0:\n    resolution: {integrity: y}\n\nsnapshots:\n\n  c@3.0.0: {}\n`,
      ),
    ).toEqual(["npm:@s/a@1.0.0", "npm:b@2.0.0"]);
    expect(
      parse("bun.lock", `"packages": {\n  "@s/a": ["@s/a@1.0.0", "", {}, "sha"],\n  "w": ["w@workspace:w"],\n}`),
    ).toEqual(["npm:@s/a@1.0.0"]);
  });

  it("reads the other ecosystems", () => {
    expect(parse("requirements.txt", "django==4.2.0\nflask>=2\nuvicorn[standard]==0.30.1")).toEqual([
      "PyPI:django@4.2.0",
      "PyPI:uvicorn@0.30.1",
    ]);
    expect(
      parse(
        "Cargo.lock",
        `[[package]]\nname = "local"\nversion = "0.1.0"\n\n[[package]]\nname = "time"\nversion = "0.1.40"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n`,
      ),
    ).toEqual(["crates.io:time@0.1.40"]);
    expect(parse("go.mod", "module x\n\ngo 1.22\n\nrequire (\n\tgolang.org/x/net v0.1.0 // indirect\n)")).toEqual([
      "Go:golang.org/x/net@0.1.0",
    ]);
    expect(parse("Gemfile.lock", "GEM\n  remote: https://rubygems.org/\n  specs:\n    rack (2.0.1)\n    rails (5.0.0)\n      rack (~> 2.0)\n\nPLATFORMS\n  ruby\n")).toEqual([
      "RubyGems:rack@2.0.1",
      "RubyGems:rails@5.0.0",
    ]);
  });
});
