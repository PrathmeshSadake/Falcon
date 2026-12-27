import type { Severity } from "@/server/review/risk";

export type FileRef = { path: string; sha: string; size: number };
export type SourceFile = { path: string; content: string };

export type DraftFinding = {
  source: "CODE" | "DEPENDENCY" | "SECRET";
  severity: Severity | null;
  verdict: "CONFIRMED" | "NEEDS_VALIDATION" | "UNREVIEWED";
  category: string;
  owasp: string | null;
  cwe: string | null;
  title: string;
  description: string;
  impact: string | null;
  recommendation: string;
  filePath: string;
  line: number | null;
  trace: string | null;
  condition: string | null;
  references: string[];
};

export type CoverageEntry = {
  scanner: string;
  state: "clean" | "findings" | "failed" | "skipped" | "inconclusive";
  detail: string;
};
