import { NonRetriableError } from "inngest";
import type { Octokit } from "octokit";
import { githubStatus } from "@/server/github/client";
import { mapLimit } from "./concurrency";
import type { FileRef, SourceFile } from "./types";

type RepoRef = { owner: string; repo: string };

export async function fetchTree(gh: Octokit, ref: RepoRef) {
  try {
    const { data: repo } = await gh.rest.repos.get(ref);
    const { data: branch } = await gh.rest.repos.getBranch({
      ...ref,
      branch: repo.default_branch,
    });
    const { data: tree } = await gh.rest.git.getTree({
      ...ref,
      tree_sha: branch.commit.sha,
      recursive: "1",
    });
    const files = tree.tree.flatMap((entry): FileRef[] =>
      entry.type === "blob" && entry.mode !== "120000" && entry.path && entry.sha
        ? [{ path: entry.path, sha: entry.sha, size: entry.size ?? 0 }]
        : [],
    );
    return {
      branch: repo.default_branch,
      commitSha: branch.commit.sha,
      files,
      truncated: tree.truncated,
    };
  } catch (error) {
    const status = githubStatus(error);
    if (status === 401) {
      throw new NonRetriableError("GitHub access expired. Sign out, then sign in again.");
    }
    if (status === 404 || status === 409) {
      throw new NonRetriableError("The repository is empty, or Falcon can no longer read it.");
    }
    throw error;
  }
}

export async function fetchFiles(
  gh: Octokit,
  ref: RepoRef,
  files: FileRef[],
): Promise<SourceFile[]> {
  const loaded = await mapLimit(files, 8, async (file) => {
    const { data } = await gh.rest.git.getBlob({ ...ref, file_sha: file.sha });
    const bytes = Buffer.from(data.content, "base64");
    if (bytes.includes(0)) return null;
    return { path: file.path, content: bytes.toString("utf8") };
  });
  return loaded.filter((file) => file !== null);
}
