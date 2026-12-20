export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

const SEVERITY_POINTS: Record<Severity, number> = {
  LOW: 1,
  MEDIUM: 5,
  HIGH: 12,
  CRITICAL: 25,
};

const SENSITIVE = [
  /auth/i,
  /migrations?\//i,
  /\.env/i,
  /Dockerfile/,
  /\.github\/workflows/,
  /payment|billing/i,
  /security/i,
];

export function computeRiskScore(
  files: { filename: string; additions: number; deletions: number }[],
  issues: { severity: Severity }[],
) {
  const lines = files.reduce((sum, f) => sum + f.additions + f.deletions, 0);
  const sensitiveFiles = files.filter((f) =>
    SENSITIVE.some((pattern) => pattern.test(f.filename)),
  ).length;
  const points = issues.reduce((sum, i) => sum + SEVERITY_POINTS[i.severity], 0);

  const size = Math.min(25, Math.round(lines / 20));
  const sensitive = Math.min(30, sensitiveFiles * 10);
  const found = Math.min(45, points);
  return size + sensitive + found;
}

export function riskLevel(score: number) {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}
