"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";
import { useTRPC } from "@/trpc/client";
import { formatDate, isActive } from "./format";
import { countLevels, levelName, SeverityTag } from "./tags";

type Scan = inferRouterOutputs<AppRouter>["scan"]["byId"];
type Finding = Scan["findings"][number];

const VERDICTS = {
  CONFIRMED: "Confirmed",
  NEEDS_VALIDATION: "Needs validation",
  UNREVIEWED: "Not verified",
};

export function ScanReport({ scanId }: { scanId: string }) {
  const trpc = useTRPC();
  const [view, setView] = useState<"list" | "markdown">("list");
  const query = useQuery({
    ...trpc.scan.byId.queryOptions({ id: scanId }),
    refetchInterval: (q) => (isActive(q.state.data?.status) ? 3000 : false),
  });

  if (query.isPending) return <p className="muted">Loading scan</p>;
  if (query.isError) {
    return <p className="notice notice--bad">{query.error.message}</p>;
  }

  const scan = query.data;
  if (isActive(scan.status)) return <Progress scan={scan} />;

  return (
    <div className="stack">
      {scan.error ? <p className="notice notice--bad">{scan.error}</p> : null}
      {scan.summary ? <p className="lead">{scan.summary}</p> : null}
      <p className="muted">
        {scan.completedAt ? formatDate(scan.completedAt) : "Not finished"}
        {scan.commitSha ? `, ${scan.branch} at ${scan.commitSha.slice(0, 7)}` : ""}
      </p>

      {scan.reportMarkdown ? (
        <div className="toolbar">
          <div className="switch" role="group" aria-label="Report format">
            <button
              type="button"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              Findings
            </button>
            <button
              type="button"
              aria-pressed={view === "markdown"}
              onClick={() => setView("markdown")}
            >
              Markdown
            </button>
          </div>
          <ReportActions
            markdown={scan.reportMarkdown}
            fileName={`${scan.repository.fullName.replace("/", "-")}-security.md`}
          />
        </div>
      ) : null}

      {view === "markdown" && scan.reportMarkdown ? (
        <pre className="report">{scan.reportMarkdown}</pre>
      ) : (
        <>
          <Findings findings={scan.findings} repo={scan.repository.fullName} sha={scan.commitSha} />
          <Coverage entries={scan.coverage} />
        </>
      )}
    </div>
  );
}

function Progress({ scan }: { scan: Scan }) {
  return (
    <div className="panel progress" role="status">
      <p className="working">{scan.stage ?? "Scanning"}</p>
      {scan.batchesTotal > 0 ? (
        <>
          <progress
            max={scan.batchesTotal}
            value={Math.min(scan.batchesDone, scan.batchesTotal)}
            aria-label="Code batches reviewed"
          />
          <p className="muted">
            {scan.batchesDone} of {scan.batchesTotal} code batches reviewed
          </p>
        </>
      ) : null}
      <p className="muted">
        The scan runs in the background. You can close this page and come back.
      </p>
    </div>
  );
}

function ReportActions({ markdown, fileName }: { markdown: string; fileName: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="toolbar__actions">
      <button type="button" className="app-link" onClick={copy}>
        {copied ? "Copied" : "Copy Markdown"}
      </button>
      <button type="button" className="app-link" onClick={download}>
        Download
      </button>
    </div>
  );
}

function Findings({
  findings,
  repo,
  sha,
}: {
  findings: Finding[];
  repo: string;
  sha: string | null;
}) {
  const [level, setLevel] = useState<Finding["severity"] | "ALL">("ALL");
  const levels = countLevels(findings);
  if (!findings.length) return null;

  const shown =
    level === "ALL" ? findings : findings.filter((f) => f.severity === level);

  return (
    <>
      <div className="switch" role="group" aria-label="Filter by level">
        <button
          type="button"
          aria-pressed={level === "ALL"}
          onClick={() => setLevel("ALL")}
        >
          All {findings.length}
        </button>
        {levels.map((entry) => (
          <button
            type="button"
            key={entry.level ?? "unrated"}
            aria-pressed={level === entry.level}
            onClick={() => setLevel(entry.level)}
          >
            {levelName(entry.level)} {entry.count}
          </button>
        ))}
      </div>
      <ul className="rows panel">
        {shown.map((finding) => (
          <li key={finding.id}>
            <FindingItem finding={finding} repo={repo} sha={sha} />
          </li>
        ))}
      </ul>
    </>
  );
}

function FindingItem({
  finding,
  repo,
  sha,
}: {
  finding: Finding;
  repo: string;
  sha: string | null;
}) {
  const place = finding.line
    ? `${finding.filePath}:${finding.line}`
    : finding.filePath;
  const path = finding.filePath.split("/").map(encodeURIComponent).join("/");
  const href = `https://github.com/${repo}/blob/${sha}/${path}${finding.line ? `#L${finding.line}` : ""}`;

  return (
    <details className="finding">
      <summary>
        <SeverityTag level={finding.severity} />
        <span className="finding__title">{finding.title}</span>
        <span className="finding__place mono">{place}</span>
      </summary>
      <div className="finding__body">
        <p className="muted">
          {[
            VERDICTS[finding.verdict],
            finding.category,
            finding.owasp && `OWASP ${finding.owasp}:2025`,
            finding.cwe,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="prewrap">{finding.description}</p>
        <Detail label="Path" text={finding.trace} />
        <Detail label="Impact" text={finding.impact} />
        <Detail label="Depends on" text={finding.condition} />
        <Detail label="Fix" text={finding.recommendation} />
        <p className="finding__links">
          <a href={href} target="_blank" rel="noreferrer">
            Open on GitHub
          </a>
          {finding.references.map((url) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              {url.split("/").pop()}
            </a>
          ))}
        </p>
      </div>
    </details>
  );
}

function Detail({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <div className="detail">
      <h3>{label}</h3>
      <p className="prewrap">{text}</p>
    </div>
  );
}

function Coverage({ entries }: { entries: Scan["coverage"] }) {
  if (!entries.length) return null;
  return (
    <section aria-labelledby="coverage-title">
      <h3 className="app-subheading" id="coverage-title">
        Coverage
      </h3>
      <dl className="coverage">
        {entries.map((entry) => (
          <div key={entry.scanner}>
            <dt>{entry.scanner}</dt>
            <dd>
              <span className={entry.state === "failed" ? "bad" : undefined}>
                {entry.state}
              </span>
              <span className="muted">{entry.detail}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
