import { Suspense } from "react";
import type { Metadata } from "next";
import { PullView } from "@/components/app/pull-view";

export const metadata: Metadata = { title: "Pull request | Falcon" };

export default function PullPage({
  params,
}: {
  params: Promise<{ prId: string }>;
}) {
  return (
    <Suspense fallback={<p className="muted">Loading</p>}>
      {params.then(({ prId }) => (
        <PullView prId={prId} />
      ))}
    </Suspense>
  );
}
