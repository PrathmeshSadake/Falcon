import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { rateLimit } from "@/lib/redis";
import { githubFor } from "@/server/github/client";
import { upsertPullRequest } from "@/server/github/pull-requests";
import { queueReview } from "@/server/review/queue";
import { protectedProcedure, router } from "../init";
import { getOwnedPull, getOwnedRepo } from "../ownership";

export const prRouter = router({
  list: protectedProcedure
    .input(z.object({ repositoryId: z.string() }))
    .query(async ({ ctx, input }) => {
      const repo = await getOwnedRepo(ctx.userId, input.repositoryId);
      const gh = await githubFor(ctx.userId);
      const { data } = await gh.rest.pulls.list({
        owner: repo.owner,
        repo: repo.name,
        state: "open",
        per_page: 50,
      });

      await Promise.all(data.map((pr) => upsertPullRequest(repo.id, pr)));
      return ctx.prisma.pull_request.findMany({
        where: {
          repositoryId: repo.id,
          number: { in: data.map((pr) => pr.number) },
        },
        orderBy: { number: "desc" },
        select: {
          id: true,
          number: true,
          title: true,
          author: true,
          draft: true,
          riskScore: true,
        },
      });
    }),

  byId: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const pr = await getOwnedPull(ctx.userId, input.id);
      const review = await ctx.prisma.review.findFirst({
        where: { pullRequestId: pr.id },
        orderBy: { createdAt: "desc" },
        include: { issues: true },
      });
      return {
        id: pr.id,
        number: pr.number,
        title: pr.title,
        author: pr.author,
        htmlUrl: pr.htmlUrl,
        baseRef: pr.baseRef,
        headRef: pr.headRef,
        repository: { id: pr.repository.id, fullName: pr.repository.fullName },
        review: review && {
          status: review.status,
          summary: review.summary,
          riskScore: review.riskScore,
          error: review.error,
          commitSha: review.commitSha,
          outdated: review.commitSha !== pr.headSha,
          issues: review.issues,
        },
      };
    }),

  files: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const pr = await getOwnedPull(ctx.userId, input.id);
      const gh = await githubFor(ctx.userId);
      const files = await gh.paginate(gh.rest.pulls.listFiles, {
        owner: pr.repository.owner,
        repo: pr.repository.name,
        pull_number: pr.number,
        per_page: 100,
      });
      return files.map((f) => ({
        filename: f.filename,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
        patch: f.patch ?? null,
      }));
    }),

  requestReview: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const pr = await getOwnedPull(ctx.userId, input.id);
      const { allowed } = await rateLimit(`rl:review:${ctx.userId}`, 20, 3600);
      if (!allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "You reached the hourly review limit.",
        });
      }

      const gh = await githubFor(ctx.userId);
      const { data } = await gh.rest.pulls.get({
        owner: pr.repository.owner,
        repo: pr.repository.name,
        pull_number: pr.number,
      });
      const latest = await upsertPullRequest(pr.repositoryId, data);
      const reviewId = await queueReview({
        pullRequestId: latest.id,
        commitSha: latest.headSha,
        force: true,
      }).catch(() => {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "The background worker is not reachable. Start Inngest, then try again.",
        });
      });
      return { reviewId };
    }),
});
