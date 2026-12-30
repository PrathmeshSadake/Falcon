import type { SourceFile } from "./types";

export type Dependency = {
  ecosystem: string;
  name: string;
  version: string;
  file: string;
};

type Pair = { name: string; version: string };

const PUBLIC_NPM = /^https:\/\/registry\.(npmjs\.org|yarnpkg\.com)\//;

type NpmEntry = {
  name?: string;
  version?: string;
  resolved?: string;
  link?: boolean;
  dependencies?: Record<string, NpmEntry>;
};

// Only packages from the public registry are kept, so private names stay private.
function npmLock(content: string): Pair[] {
  const lock = JSON.parse(content) as {
    packages?: Record<string, NpmEntry>;
    dependencies?: Record<string, NpmEntry>;
  };
  const pairs: Pair[] = [];
  const add = (name: string, entry: NpmEntry) => {
    if (entry.link || !entry.version) return;
    if (!entry.resolved || !PUBLIC_NPM.test(entry.resolved)) return;
    pairs.push({ name, version: entry.version });
  };

  if (lock.packages) {
    for (const [path, entry] of Object.entries(lock.packages)) {
      const index = path.lastIndexOf("node_modules/");
      if (index === -1) continue;
      add(entry.name ?? path.slice(index + "node_modules/".length), entry);
    }
    return pairs;
  }

  const walk = (deps: Record<string, NpmEntry> = {}) => {
    for (const [name, entry] of Object.entries(deps)) {
      add(name, entry);
      walk(entry.dependencies);
    }
  };
  walk(lock.dependencies);
  return pairs;
}

function yarnLock(content: string): Pair[] {
  const pairs: Pair[] = [];
  for (const block of content.split(/\n(?=\S)/)) {
    const berry = block.match(/^\s+resolution: "((?:@[^/"]+\/)?[^@"]+)@npm:([^"]+)"/m);
    if (berry) {
      pairs.push({ name: berry[1], version: berry[2] });
      continue;
    }
    const name = block.match(/^"?((?:@[^/"]+\/)?[^@"\s]+)@/)?.[1];
    const version = block.match(/^\s+version "([^"]+)"/m)?.[1];
    const resolved = block.match(/^\s+resolved "([^"]+)"/m)?.[1];
    if (name && version && resolved && PUBLIC_NPM.test(resolved)) {
      pairs.push({ name, version });
    }
  }
  return pairs;
}

function pnpmLock(content: string): Pair[] {
  const section = content.split(/^packages:\s*$/m)[1]?.split(/^\S/m)[0] ?? "";
  return [
    ...section.matchAll(
      /^ {2}['"]?\/?((?:@[^/'"\s]+\/)?[^@/'"\s]+)[@/](\d[^('":\s_]*)/gm,
    ),
  ].map((m) => ({ name: m[1], version: m[2] }));
}

function bunLock(content: string): Pair[] {
  return [
    ...content.matchAll(/: \["((?:@[^/"]+\/)?[^@"]+)@(\d[^"]*)", ""/g),
  ].map((m) => ({ name: m[1], version: m[2] }));
}

function requirements(content: string): Pair[] {
  return [
    ...content.matchAll(/^\s*([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*==\s*([\w.!+-]+)/gm),
  ].map((m) => ({ name: m[1], version: m[2] }));
}

function tomlPackages(content: string, isPublic: (block: string) => boolean): Pair[] {
  return content
    .split(/^\[\[package\]\]\s*$/m)
    .slice(1)
    .flatMap((block) => {
      const name = block.match(/^name = "([^"]+)"/m)?.[1];
      const version = block.match(/^version = "([^"]+)"/m)?.[1];
      return name && version && isPublic(block) ? [{ name, version }] : [];
    });
}

function goMod(content: string): Pair[] {
  return [
    ...content.matchAll(/^\s*(?:require\s+)?([\w.-]+\.[\w.-]+\/\S+)\s+v(\d\S*)/gm),
  ].map((m) => ({ name: m[1], version: m[2] }));
}

function gemfileLock(content: string): Pair[] {
  const section = content.match(/^GEM\n([\s\S]*?)(?=^\S|$(?![\s\S]))/m)?.[1] ?? "";
  return [...section.matchAll(/^ {4}(\S+) \(([^)]+)\)$/gm)].map((m) => ({
    name: m[1],
    version: m[2],
  }));
}

function composerLock(content: string): Pair[] {
  const lock = JSON.parse(content) as {
    packages?: Pair[];
    "packages-dev"?: Pair[];
  };
  return [...(lock.packages ?? []), ...(lock["packages-dev"] ?? [])].map((p) => ({
    name: p.name,
    version: p.version.replace(/^v/, ""),
  }));
}

function parserFor(path: string): [string, (content: string) => Pair[]] | null {
  const name = path.split("/").pop() ?? "";
  if (name === "package-lock.json" || name === "npm-shrinkwrap.json") return ["npm", npmLock];
  if (name === "yarn.lock") return ["npm", yarnLock];
  if (name === "pnpm-lock.yaml") return ["npm", pnpmLock];
  if (name === "bun.lock") return ["npm", bunLock];
  if (/^requirements.*\.txt$/.test(name)) return ["PyPI", requirements];
  if (name === "poetry.lock") {
    return ["PyPI", (c) => tomlPackages(c, (b) => !b.includes("[package.source]"))];
  }
  if (name === "uv.lock") {
    return ["PyPI", (c) => tomlPackages(c, (b) => b.includes("https://pypi.org/"))];
  }
  if (name === "Cargo.lock") {
    return [
      "crates.io",
      (c) => tomlPackages(c, (b) => b.includes("github.com/rust-lang/crates.io-index")),
    ];
  }
  if (name === "go.mod") return ["Go", goMod];
  if (name === "Gemfile.lock") return ["RubyGems", gemfileLock];
  if (name === "composer.lock") return ["Packagist", composerLock];
  return null;
}

export function parseLockfile(file: SourceFile): Dependency[] {
  const parser = parserFor(file.path);
  if (!parser) return [];
  const [ecosystem, parse] = parser;

  const unique = new Map<string, Dependency>();
  for (const { name, version } of parse(file.content)) {
    unique.set(`${name}@${version}`, { ecosystem, name, version, file: file.path });
  }
  return [...unique.values()];
}
