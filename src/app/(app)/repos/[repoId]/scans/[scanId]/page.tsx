import { Suspense } from "react";
import type { Metadata } from "next";
import { ScanView } from "@/components/app/scan-view";

export const metadata: Metadata = { title: "Security scan | Falcon" };

export default function ScanPage({
  params,
}: {
  params: Promise<{ scanId: string }>;
}) {
  return (
    <Suspense fallback={<p className="muted">Loading</p>}>
      {params.then(({ scanId }) => (
        <ScanView scanId={scanId} />
      ))}
    </Suspense>
  );
}
