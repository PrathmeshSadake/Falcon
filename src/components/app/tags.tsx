import { riskLevel, type Severity } from "@/server/review/risk";

type Level = Severity | null;

const LABELS: Record<Severity, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};
const ORDER: Level[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", null];

export const levelName = (level: Level) => (level ? LABELS[level] : "Unrated");
const levelKey = (level: Level) => (level ?? "unrated").toLowerCase();

export function SeverityTag({ level, count }: { level: Level; count?: number }) {
  return (
    <span className="tag" data-level={levelKey(level)}>
      {count === undefined ? null : `${count} `}
      {levelName(level)}
    </span>
  );
}

export function countLevels(findings: { severity: Level }[]) {
  return ORDER.map((level) => ({
    level,
    count: findings.filter((f) => f.severity === level).length,
  })).filter((entry) => entry.count > 0);
}

export function SeverityCounts({ findings }: { findings: { severity: Level }[] }) {
  if (!findings.length) return <span className="muted">No issues found</span>;
  return (
    <span className="tag-row">
      {countLevels(findings).map(({ level, count }) => (
        <SeverityTag key={levelKey(level)} level={level} count={count} />
      ))}
    </span>
  );
}

const RISK_LEVELS = { high: "critical", medium: "medium", low: "low" };

export function RiskTag({ score }: { score: number | null }) {
  if (score === null) return <span className="muted">Not reviewed</span>;
  const level = riskLevel(score);
  return (
    <span className="tag" data-level={RISK_LEVELS[level]}>
      Risk {score}, {level}
    </span>
  );
}
