import { parsePatch } from "@/server/review/diff";
import type { Severity } from "@/server/review/risk";
import { SeverityTag } from "./tags";

type Issue = {
  id: string;
  line: number;
  severity: Severity;
  title: string;
  explanation: string;
  suggestedFix: string | null;
};

export function DiffView({
  filename,
  patch,
  issues,
}: {
  filename: string;
  patch: string | null;
  issues: Issue[];
}) {
  return (
    <article className="panel diff">
      <h2 className="diff__file mono">{filename}</h2>
      {patch === null ? (
        <p className="muted diff__empty">GitHub does not show a diff for this file.</p>
      ) : (
        parsePatch(patch).map((row, index) => {
          const line = "newLine" in row ? row.newLine : null;
          const notes = line === null ? [] : issues.filter((i) => i.line === line);
          return (
            <div key={index}>
              <div className="diff__row" data-type={row.type} data-flagged={notes.length > 0}>
                <span className="diff__line">{line}</span>
                <code>{row.text}</code>
              </div>
              {notes.map((issue) => (
                <div className="diff__note" key={issue.id}>
                  <p>
                    <SeverityTag level={issue.severity} /> <strong>{issue.title}</strong>
                  </p>
                  <p className="prewrap">{issue.explanation}</p>
                  {issue.suggestedFix ? (
                    <pre className="report">{issue.suggestedFix}</pre>
                  ) : null}
                </div>
              ))}
            </div>
          );
        })
      )}
    </article>
  );
}
