import { Suspense } from "react";
import type { Metadata } from "next";
import { RepoView } from "@/components/app/repo-view";

export const metadata: Metadata = { title: "Repository | Falcon" };

export default function RepoPage({
  params,
}: {
  params: Promise<{ repoId: string }>;
}) {
  return (
    <Suspense fallback={<p className="muted">Loading</p>}>
      {params.then(({ repoId }) => (
        <RepoView repoId={repoId} />
      ))}
    </Suspense>
  );
}
