"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { formatDate } from "./format";
import { ScanReport } from "./scan-report";

export function ScanView({ scanId }: { scanId: string }) {
  const trpc = useTRPC();
  const scan = useQuery(trpc.scan.byId.queryOptions({ id: scanId }));

  return (
    <>
      {scan.data ? (
        <>
          <Link className="app-link" href={`/repos/${scan.data.repository.id}`}>
            {scan.data.repository.fullName}
          </Link>
          <h1 className="app-title">Scan from {formatDate(scan.data.createdAt)}</h1>
        </>
      ) : null}
      <ScanReport scanId={scanId} />
    </>
  );
}
