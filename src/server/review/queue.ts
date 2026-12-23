import { inngest } from "@/inngest/client";
import { prisma } from "@/lib/prisma";

export async function queueReview(opts: {
  pullRequestId: string;
  commitSha: string;
  force: boolean;
}) {
  const { pullRequestId, commitSha, force } = opts;
  const key = { pullRequestId_commitSha: { pullRequestId, commitSha } };

  const existing = await prisma.review.findUnique({ where: key });
  if (existing && !force && existing.status !== "FAILED") return existing.id;

  const review = await prisma.review.upsert({
    where: key,
    create: { pullRequestId, commitSha },
    update: { status: "PENDING", error: null },
  });

  try {
    await inngest.send({
      name: "github/pr.review.requested",
      data: { pullRequestId, commitSha, force },
    });
  } catch (error) {
    await prisma.review.update({
      where: { id: review.id },
      data: { status: "FAILED", error: "The background worker is not reachable." },
    });
    throw error;
  }
  return review.id;
}
