import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { upsertPullRequest, type GithubPull } from "@/server/github/pull-requests";
import { verifyGithubSignature } from "@/server/github/verify-webhook";
import { queueReview } from "@/server/review/queue";

const REVIEW_ACTIONS = new Set([
  "opened",
  "synchronize",
  "reopened",
  "ready_for_review",
]);

type PullRequestPayload = {
  action: string;
  repository: { id: number };
  pull_request: GithubPull;
};

async function handlePullRequest(payload: PullRequestPayload) {
  const repos = await prisma.repository.findMany({
    where: {
      githubId: BigInt(payload.repository.id),
      disconnectedAt: null,
      webhookId: { not: null },
    },
    orderBy: { createdAt: "asc" },
  });

  for (const [index, repo] of repos.entries()) {
    const pr = await upsertPullRequest(repo.id, payload.pull_request);
    // Only the first connection posts, so a shared repository gets one review.
    if (index === 0 && REVIEW_ACTIONS.has(payload.action) && !pr.draft) {
      await queueReview({
        pullRequestId: pr.id,
        commitSha: pr.headSha,
        force: false,
      });
    }
  }
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");
  if (!verifyGithubSignature(rawBody, signature, env.GITHUB_WEBHOOK_SECRET)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const event = req.headers.get("x-github-event") ?? "unknown";
  const id = req.headers.get("x-github-delivery") ?? crypto.randomUUID();
  const delivery = await prisma.webhook_delivery.upsert({
    where: { id },
    create: { id, event },
    update: {},
  });
  if (delivery.processedAt) return Response.json({ ok: true, duplicate: true });

  if (event === "pull_request") await handlePullRequest(JSON.parse(rawBody));

  await prisma.webhook_delivery.update({
    where: { id },
    data: { processedAt: new Date() },
  });
  return Response.json({ ok: true }, { status: 202 });
}
