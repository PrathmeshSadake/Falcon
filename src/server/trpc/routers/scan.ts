import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { rateLimit } from "@/lib/redis";
import { sortFindings } from "@/server/scan/report";
import { queueScan } from "@/server/scan/queue";
import type { CoverageEntry } from "@/server/scan/types";
import { protectedProcedure, router } from "../init";
import { getOwnedRepo } from "../ownership";

export const scanRouter = router({
  list: protectedProcedure
    .input(z.object({ repositoryId: z.string() }))
    .query(async ({ ctx, input }) => {
      const repo = await getOwnedRepo(ctx.userId, input.repositoryId);
      return ctx.prisma.scan.findMany({
        where: { repositoryId: repo.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          status: true,
          commitSha: true,
          createdAt: true,
          findings: { select: { severity: true } },
        },
      });
    }),

  byId: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const scan = await ctx.prisma.scan.findFirst({
        where: {
          id: input.id,
          repository: { userId: ctx.userId, disconnectedAt: null },
        },
        include: {
          findings: true,
          repository: { select: { id: true, fullName: true } },
        },
      });
      if (!scan) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Scan not found" });
      }
      return {
        ...scan,
        coverage: (scan.coverage ?? []) as CoverageEntry[],
        findings: sortFindings(scan.findings),
      };
    }),

  request: protectedProcedure
    .input(z.object({ repositoryId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const repo = await getOwnedRepo(ctx.userId, input.repositoryId);
      const { allowed } = await rateLimit(`rl:scan:${ctx.userId}`, 10, 3600);
      if (!allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "You reached the hourly scan limit.",
        });
      }
      return { id: await queueScan(repo.id) };
    }),
});
