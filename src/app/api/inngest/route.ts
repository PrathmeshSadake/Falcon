import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { reviewPullRequest } from "@/inngest/functions/review-pr";
import { scanRepository } from "@/inngest/functions/scan-repo";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [reviewPullRequest, scanRepository],
});
