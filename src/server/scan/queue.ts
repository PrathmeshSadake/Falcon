import { inngest } from "@/inngest/client";
import { prisma } from "@/lib/prisma";

const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export async function queueScan(repositoryId: string) {
  await prisma.scan.updateMany({
    where: {
      repositoryId,
      status: { in: ["PENDING", "RUNNING"] },
      createdAt: { lt: new Date(Date.now() - STALE_AFTER_MS) },
    },
    data: { status: "FAILED", error: "The scan stopped before it finished." },
  });

  const active = await prisma.scan.findFirst({
    where: { repositoryId, status: { in: ["PENDING", "RUNNING"] } },
  });
  if (active) return active.id;

  const scan = await prisma.scan.create({
    data: { repositoryId, stage: "Waiting for a worker" },
  });
  try {
    await inngest.send({
      name: "repo/scan.requested",
      data: { scanId: scan.id, repositoryId },
    });
  } catch (error) {
    console.error("Could not queue the scan:", error);
    await prisma.scan.update({
      where: { id: scan.id },
      data: {
        status: "FAILED",
        stage: null,
        error: "The background worker is not reachable. Start Inngest, then scan again.",
      },
    });
  }
  return scan.id;
}
