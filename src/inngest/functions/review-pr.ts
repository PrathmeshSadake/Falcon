import { prisma } from "@/lib/prisma";
import { githubFor } from "@/server/github/client";
import { chunkFiles, reviewableFiles, reviewChunk } from "@/server/review/engine";
import { publishReview } from "@/server/review/publish";
import { computeRiskScore } from "@/server/review/risk";
import { inngest } from "../client";

type ReviewEvent = { pullRequestId: string; commitSha: string; force?: boolean };

export const reviewPullRequest = inngest.createFunction(
  {
    id: "review-pull-request",
    triggers: { event: "github/pr.review.requested" },
    retries: 3,
    concurrency: [
      { key: "event.data.pullRequestId", limit: 1 },
      { limit: 5 },
    ],
    onFailure: async ({ event, error }) => {
      const { pullRequestId, commitSha } = event.data.event.data as ReviewEvent;
      await prisma.review.updateMany({
        where: { pullRequestId, commitSha },
        data: { status: "FAILED", error: error.message.slice(0, 1000) },
      });
    },
  },
  async ({ event, step }) => {
    const { pullRequestId, commitSha, force } = event.data as ReviewEvent;

    // Step results are stored by Inngest: plain JSON only, no tokens or BigInt.
    const target = await step.run("load-context", async () => {
      const pr = await prisma.pull_request.findUniqueOrThrow({
        where: { id: pullRequestId },
        include: { repository: true },
      });
      return {
        userId: pr.repository.userId,
        owner: pr.repository.owner,
        repo: pr.repository.name,
        number: pr.number,
      };
    });

    const reviewId = await step.run("mark-running", async () => {
      const review = await prisma.review.upsert({
        where: { pullRequestId_commitSha: { pullRequestId, commitSha } },
        create: { pullRequestId, commitSha, status: "RUNNING" },
        update: {
          status: "RUNNING",
          error: null,
          ...(force ? { githubReviewId: null } : {}),
        },
      });
      return review.id;
    });

    const files = await step.run("fetch-diff", async () => {
      const gh = await githubFor(target.userId);
      const all = await gh.paginate(gh.rest.pulls.listFiles, {
        owner: target.owner,
        repo: target.repo,
        pull_number: target.number,
        per_page: 100,
      });
      return reviewableFiles(
        all.map((f) => ({
          filename: f.filename,
          patch: f.patch ?? "",
          additions: f.additions,
          deletions: f.deletions,
        })),
      );
    });

    const results = await Promise.all(
      chunkFiles(files).map((chunk, i) =>
        step.run(`ai-review-${i}`, () => reviewChunk(chunk)),
      ),
    );
    const issues = results.flatMap((r) => r.issues);
    const summary =
      results.map((r) => r.summary).join("\n\n") || "No changes to review.";
    const riskScore = computeRiskScore(files, issues);

    await step.run("save-results", async () => {
      await prisma.$transaction([
        prisma.review_issue.deleteMany({ where: { reviewId } }),
        prisma.review_issue.createMany({
          data: issues.map(({ file, ...issue }) => ({
            reviewId,
            filePath: file,
            ...issue,
          })),
        }),
        prisma.review.update({
          where: { id: reviewId },
          data: { summary, riskScore },
        }),
        prisma.pull_request.update({
          where: { id: pullRequestId },
          data: { riskScore },
        }),
      ]);
    });

    await step.run("publish-to-github", async () => {
      const review = await prisma.review.findUniqueOrThrow({
        where: { id: reviewId },
      });
      if (review.githubReviewId) return;

      const githubReviewId = await publishReview({
        gh: await githubFor(target.userId),
        owner: target.owner,
        repo: target.repo,
        pullNumber: target.number,
        commitSha,
        summary,
        riskScore,
        issues,
      });
      await prisma.review.update({
        where: { id: reviewId },
        data: { githubReviewId: BigInt(githubReviewId) },
      });
    });

    await step.run("mark-completed", async () => {
      await prisma.review.update({
        where: { id: reviewId },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
    });

    return { reviewId, riskScore, issues: issues.length };
  },
);
