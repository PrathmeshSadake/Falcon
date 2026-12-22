import type { Octokit } from "octokit";
import { githubStatus } from "@/server/github/client";
import type { ReviewIssue } from "./engine";

const RANK = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 } as const;
const MAX_COMMENTS = 30;

function fenceFor(code: string) {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((s) => s.length));
  return "`".repeat(Math.max(3, longest + 1));
}

function commentBody(issue: ReviewIssue) {
  const heading = `**${issue.title}** (${issue.severity.toLowerCase()}, ${issue.category})`;
  const parts = [heading, issue.explanation];
  if (issue.suggestedFix !== null) {
    const fence = fenceFor(issue.suggestedFix);
    parts.push(`${fence}suggestion\n${issue.suggestedFix}\n${fence}`);
  }
  return parts.join("\n\n");
}

export async function publishReview(opts: {
  gh: Octokit;
  owner: string;
  repo: string;
  pullNumber: number;
  commitSha: string;
  summary: string;
  riskScore: number;
  issues: ReviewIssue[];
}) {
  const top = [...opts.issues]
    .sort((a, b) => RANK[b.severity] - RANK[a.severity])
    .slice(0, MAX_COMMENTS);
  const body = `## Falcon review: risk ${opts.riskScore}/100\n\n${opts.summary}`;
  const review = {
    owner: opts.owner,
    repo: opts.repo,
    pull_number: opts.pullNumber,
    commit_id: opts.commitSha,
    event: "COMMENT" as const,
  };

  try {
    const { data } = await opts.gh.rest.pulls.createReview({
      ...review,
      body,
      comments: top.map((issue) => ({
        path: issue.file,
        line: issue.line,
        side: "RIGHT" as const,
        body: commentBody(issue),
      })),
    });
    return data.id;
  } catch (error) {
    if (githubStatus(error) !== 422 || top.length === 0) throw error;
  }

  // The diff can move between the fetch and the post, so fall back to one comment.
  const list = top
    .map((i) => `- \`${i.file}:${i.line}\` **${i.title}** (${i.severity.toLowerCase()}): ${i.explanation}`)
    .join("\n");
  const { data } = await opts.gh.rest.pulls.createReview({
    ...review,
    body: `${body}\n\n${list}`,
  });
  return data.id;
}
