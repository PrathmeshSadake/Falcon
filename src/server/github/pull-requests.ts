import { prisma } from "@/lib/prisma";

export type GithubPull = {
  id: number | bigint;
  number: number;
  title: string;
  state: string;
  draft?: boolean;
  html_url: string;
  user: { login: string } | null;
  head: { sha: string; ref: string };
  base: { ref: string };
};

export function upsertPullRequest(repositoryId: string, pr: GithubPull) {
  const data = {
    githubId: BigInt(pr.id),
    title: pr.title,
    state: pr.state,
    draft: pr.draft ?? false,
    author: pr.user?.login ?? "unknown",
    headSha: pr.head.sha,
    headRef: pr.head.ref,
    baseRef: pr.base.ref,
    htmlUrl: pr.html_url,
  };
  return prisma.pull_request.upsert({
    where: { repositoryId_number: { repositoryId, number: pr.number } },
    create: { repositoryId, number: pr.number, ...data },
    update: data,
  });
}
