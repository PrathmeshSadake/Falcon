import type { Severity } from "@/server/review/risk";
import { mapLimit } from "./concurrency";
import type { Dependency } from "./lockfiles";
import type { DraftFinding } from "./types";

const API = "https://api.osv.dev/v1";
const BATCH_SIZE = 500;
const SEVERITIES: Record<string, Severity> = {
  LOW: "LOW",
  MODERATE: "MEDIUM",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
};
const RANK: Severity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export type Advisory = {
  id: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  withdrawn?: string;
  database_specific?: { severity?: string; cwe_ids?: string[] };
  affected?: {
    package?: { name: string; ecosystem: string };
    ranges?: { events: { fixed?: string }[] }[];
  }[];
};

async function osv<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: body ? { "content-type": "application/json" } : undefined,
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`OSV returned ${res.status}`);
  return (await res.json()) as T;
}

// The same defect often has a GHSA record and a PYSEC or GO record.
function withoutAliases(advisories: Advisory[]) {
  const ordered = [...advisories].sort(
    (a, b) => Number(b.id.startsWith("GHSA-")) - Number(a.id.startsWith("GHSA-")),
  );
  const seen = new Set<string>();
  return ordered.filter((advisory) => {
    const ids = [advisory.id, ...(advisory.aliases ?? [])];
    if (ids.some((id) => seen.has(id))) return false;
    ids.forEach((id) => seen.add(id));
    return true;
  });
}

function fixedVersions(advisory: Advisory, dep: Dependency) {
  return (advisory.affected ?? [])
    .filter((a) => a.package?.name.toLowerCase() === dep.name.toLowerCase())
    .flatMap((a) => a.ranges ?? [])
    .flatMap((r) => r.events)
    .flatMap((e) => (e.fixed ? [e.fixed] : []));
}

export function dependencyFinding(
  dep: Dependency,
  found: Advisory[],
): DraftFinding | null {
  const advisories = withoutAliases(found.filter((a) => !a.withdrawn));
  if (!advisories.length) return null;

  const severity = advisories
    .map((a) => SEVERITIES[a.database_specific?.severity?.toUpperCase() ?? ""])
    .filter((s): s is Severity => Boolean(s))
    .sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0];
  const lines = advisories.map((a) => {
    const cve = a.aliases?.find((id) => id.startsWith("CVE-"));
    const fixed = [...new Set(fixedVersions(a, dep))];
    const text = a.summary ?? a.details?.split("\n")[0].slice(0, 200) ?? "No summary";
    return `${cve ?? a.id}: ${text}${fixed.length ? ` (fixed in ${fixed.join(", ")})` : ""}`;
  });
  const hasFix = advisories.some((a) => fixedVersions(a, dep).length > 0);
  const count = advisories.length;

  return {
    source: "DEPENDENCY",
    severity: severity ?? null,
    verdict: "CONFIRMED",
    category: "vulnerable-dependency",
    owasp: "A03",
    cwe: advisories[0].database_specific?.cwe_ids?.[0] ?? null,
    title: `${dep.name} ${dep.version} has ${count} known ${count === 1 ? "vulnerability" : "vulnerabilities"}`,
    description: lines.join("\n"),
    impact:
      "The installed version matches a published advisory. Whether your code reaches the affected function was not checked.",
    recommendation: hasFix
      ? `Upgrade ${dep.name} to a fixed version listed above, then update the lockfile.`
      : `No fixed version is published for ${dep.name}. Replace it or limit how it is used.`,
    filePath: dep.file,
    line: null,
    trace: null,
    condition: null,
    references: advisories.map((a) => `https://osv.dev/vulnerability/${a.id}`),
  };
}

export async function auditDependencies(deps: Dependency[]) {
  const matches: { dep: Dependency; ids: string[] }[] = [];

  for (let i = 0; i < deps.length; i += BATCH_SIZE) {
    const batch = deps.slice(i, i + BATCH_SIZE);
    const { results } = await osv<{ results: { vulns?: { id: string }[] }[] }>(
      "/querybatch",
      {
        queries: batch.map((d) => ({
          package: { ecosystem: d.ecosystem, name: d.name },
          version: d.version,
        })),
      },
    );
    results.forEach((result, index) => {
      if (result.vulns?.length) {
        matches.push({ dep: batch[index], ids: result.vulns.map((v) => v.id) });
      }
    });
  }

  const ids = [...new Set(matches.flatMap((m) => m.ids))];
  const records = await mapLimit(ids, 10, (id) =>
    osv<Advisory>(`/vulns/${encodeURIComponent(id)}`),
  );
  const byId = new Map(records.map((r) => [r.id, r]));

  return matches.flatMap(({ dep, ids: matched }) => {
    const finding = dependencyFinding(
      dep,
      matched.flatMap((id) => byId.get(id) ?? []),
    );
    return finding ? [finding] : [];
  });
}
