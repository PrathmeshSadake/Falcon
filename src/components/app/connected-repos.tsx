"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { formatDate, isActive } from "./format";
import { SeverityCounts } from "./tags";

export function ConnectedRepos() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const repos = useQuery({
    ...trpc.repo.listConnected.queryOptions(),
    refetchInterval: (query) =>
      query.state.data?.some((r) => isActive(r.latestScan?.status)) ? 4000 : false,
  });
  const disconnect = useMutation(
    trpc.repo.disconnect.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.repo.listConnected.queryKey(),
        }),
    }),
  );

  if (repos.isPending) return <p className="muted">Loading repositories</p>;
  if (repos.isError) {
    return <p className="notice notice--bad">{repos.error.message}</p>;
  }
  if (!repos.data.length) {
    return (
      <p className="notice">
        No repository is connected yet. Connect one below and Falcon scans it in
        the background.
      </p>
    );
  }

  return (
    <section className="panel" aria-label="Connected repositories">
      {disconnect.isError ? (
        <p className="notice notice--bad">{disconnect.error.message}</p>
      ) : null}
      <ul className="rows">
        {repos.data.map((repo) => (
          <li className="row" key={repo.id}>
            <div className="row__main">
              <Link className="row__title" href={`/repos/${repo.id}`}>
                {repo.fullName}
              </Link>
              <p className="muted">
                {repo.private ? "Private" : "Public"}
                {repo.latestScan?.completedAt
                  ? `, scanned ${formatDate(repo.latestScan.completedAt)}`
                  : ""}
              </p>
            </div>
            <div className="row__side">
              <ScanState scan={repo.latestScan} />
              <button
                type="button"
                className="app-link"
                disabled={disconnect.isPending}
                onClick={() => {
                  if (window.confirm(`Disconnect ${repo.fullName}?`)) {
                    disconnect.mutate({ id: repo.id });
                  }
                }}
              >
                Disconnect
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ScanState({
  scan,
}: {
  scan: {
    status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
    stage: string | null;
    findings: Parameters<typeof SeverityCounts>[0]["findings"];
  } | null;
}) {
  if (!scan) return <span className="muted">Not scanned</span>;
  if (isActive(scan.status)) {
    return <span className="working">{scan.stage ?? "Scanning"}</span>;
  }
  if (scan.status === "FAILED") return <span className="bad">Scan failed</span>;
  return <SeverityCounts findings={scan.findings} />;
}
