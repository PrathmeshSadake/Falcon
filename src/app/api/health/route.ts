import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("deep") === "1") {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      return Response.json({ status: "db_unreachable" }, { status: 503 });
    }
  }
  return Response.json({ status: "ok" });
}
