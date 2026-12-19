import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { githubStatus } from "@/server/github/client";

export async function createContext(opts: { headers: Headers }) {
  const session = await auth.api.getSession({ headers: opts.headers });
  return { prisma, session };
}

const t = initTRPC.context<Awaited<ReturnType<typeof createContext>>>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    // Unexpected errors keep their details on the server.
    if (error.code !== "INTERNAL_SERVER_ERROR" || !error.cause) return shape;
    const message =
      githubStatus(error.cause) === 401
        ? "GitHub access expired. Sign out, then sign in again."
        : "Something went wrong. Try again.";
    return { ...shape, message };
  },
});

export const router = t.router;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { prisma: ctx.prisma, userId: ctx.session.user.id } });
});
