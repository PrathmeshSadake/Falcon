import { Octokit } from "octokit";
import { prisma } from "@/lib/prisma";

export async function githubFor(userId: string) {
  const account = await prisma.account.findFirst({
    where: { userId, providerId: "github" },
    select: { accessToken: true },
  });
  if (!account?.accessToken) throw new Error("GitHub account not linked");
  return new Octokit({ auth: account.accessToken });
}

export function githubStatus(error: unknown) {
  return typeof error === "object" && error !== null && "status" in error
    ? Number(error.status)
    : null;
}
