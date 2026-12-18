import type { Octokit } from "octokit";
import { env } from "@/lib/env";
import { githubStatus } from "./client";

export async function ensureWebhook(gh: Octokit, owner: string, repo: string) {
  try {
    const { data } = await gh.rest.repos.createWebhook({
      owner,
      repo,
      events: ["pull_request"],
      config: {
        url: env.GITHUB_WEBHOOK_URL,
        content_type: "json",
        secret: env.GITHUB_WEBHOOK_SECRET,
      },
    });
    return data.id;
  } catch (error) {
    if (githubStatus(error) !== 422) return null;
  }

  // GitHub answers 422 when this webhook already exists.
  try {
    const { data } = await gh.rest.repos.listWebhooks({
      owner,
      repo,
      per_page: 100,
    });
    return (
      data.find((hook) => hook.config.url === env.GITHUB_WEBHOOK_URL)?.id ??
      null
    );
  } catch {
    return null;
  }
}
