import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { cached } from "@/lib/redis";
import { githubFor, githubStatus } from "@/server/github/client";
import { ensureWebhook } from "@/server/github/webhooks";
import { queueScan } from "@/server/scan/queue";
import { protectedProcedure, router } from "../init";
import { getOwnedRepo } from "../ownership";

const MAX_PAGES = 5;

async function listRepositories(userId: string) {
  const gh = await githubFor(userId);
  const pages = gh.paginate.iterator(gh.rest.repos.listForAuthenticatedUser, {
    per_page: 100,
    sort: "updated",
  });

  const repos = [];
  let page = 0;
  for await (const { data } of pages) {
    repos.push(
      ...data.map((r) => ({
        githubId: String(r.id),
        fullName: r.full_name,
        private: r.private,
        language: r.language ?? null,
        updatedAt: r.updated_at ?? null,
      })),
    );
    if (++page >= MAX_PAGES) break;
  }
  return repos;
}

export const repoRouter = router({
  listGithub: protectedProcedure.query(({ ctx }) =>
    cached(`gh:repos:${ctx.userId}`, 120, () => listRepositories(ctx.userId)),
  ),

  listConnected: protectedProcedure.query(async ({ ctx }) => {
    const repos = await ctx.prisma.repository.findMany({
      where: { userId: ctx.userId, disconnectedAt: null },
      orderBy: { fullName: "asc" },
      include: {
        scans: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            stage: true,
            completedAt: true,
            findings: { select: { severity: true } },
          },
        },
      },
    });
    return repos.map(({ scans, ...repo }) => ({
      id: repo.id,
      githubId: String(repo.githubId),
      fullName: repo.fullName,
      private: repo.private,
      autoReview: repo.webhookId !== null,
      latestScan: scans[0] ?? null,
    }));
  }),

  byId: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const repo = await getOwnedRepo(ctx.userId, input.id);
      return {
        id: repo.id,
        fullName: repo.fullName,
        private: repo.private,
        autoReview: repo.webhookId !== null,
      };
    }),

  connect: protectedProcedure
    .input(
      z.object({
        fullName: z
          .string()
          .trim()
          .regex(/^[\w.-]+\/[\w.-]+$/, "Use the form owner/name"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [owner, name] = input.fullName.split("/");
      const gh = await githubFor(ctx.userId);

      const { data: found } = await gh.rest.repos
        .get({ owner, repo: name })
        .catch((error) => {
          if (githubStatus(error) === 404) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "GitHub cannot find that repository, or your account cannot read it.",
            });
          }
          throw error;
        });

      const webhookId = found.permissions?.admin
        ? await ensureWebhook(gh, found.owner.login, found.name)
        : null;
      const data = {
        owner: found.owner.login,
        name: found.name,
        fullName: found.full_name,
        private: found.private,
        webhookId: webhookId === null ? null : BigInt(webhookId),
        disconnectedAt: null,
      };
      const key = { userId: ctx.userId, githubId: BigInt(found.id) };
      const repo = await ctx.prisma.repository.upsert({
        where: { userId_githubId: key },
        create: { ...key, ...data },
        update: data,
      });

      await queueScan(repo.id);
      return { id: repo.id };
    }),

  disconnect: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const repo = await getOwnedRepo(ctx.userId, input.id);

      if (repo.webhookId) {
        const shared = await ctx.prisma.repository.count({
          where: {
            webhookId: repo.webhookId,
            disconnectedAt: null,
            id: { not: repo.id },
          },
        });
        if (!shared) {
          const gh = await githubFor(ctx.userId);
          await gh.rest.repos
            .deleteWebhook({
              owner: repo.owner,
              repo: repo.name,
              hook_id: Number(repo.webhookId),
            })
            .catch(() => {});
        }
      }

      await ctx.prisma.repository.update({
        where: { id: repo.id },
        data: { disconnectedAt: new Date(), webhookId: null },
      });
      return { id: repo.id };
    }),
});
