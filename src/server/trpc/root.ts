import { router } from "./init";
import { prRouter } from "./routers/pr";
import { repoRouter } from "./routers/repo";
import { scanRouter } from "./routers/scan";

export const appRouter = router({
  repo: repoRouter,
  pr: prRouter,
  scan: scanRouter,
});

export type AppRouter = typeof appRouter;
