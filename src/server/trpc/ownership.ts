import { TRPCError } from "@trpc/server";
import { prisma } from "@/lib/prisma";

export async function getOwnedRepo(userId: string, repositoryId: string) {
  const repo = await prisma.repository.findFirst({
    where: { id: repositoryId, userId, disconnectedAt: null },
  });
  if (!repo) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Repository not found" });
  }
  return repo;
}

export async function getOwnedPull(userId: string, pullRequestId: string) {
  const pr = await prisma.pull_request.findFirst({
    where: {
      id: pullRequestId,
      repository: { userId, disconnectedAt: null },
    },
    include: { repository: true },
  });
  if (!pr) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Pull request not found" });
  }
  return pr;
}
