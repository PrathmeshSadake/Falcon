"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { formatDate, isActive } from "./format";
import { ScanReport } from "./scan-report";
import { RiskTag, SeverityCounts } from "./tags";

export function RepoView({ repoId }: { repoId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const repo = useQuery(trpc.repo.byId.queryOptions({ id: repoId }));
  const scans = useQuery({
    ...trpc.scan.list.queryOptions({ repositoryId: repoId }),
    refetchInterval: (query) =>
      isActive(query.state.data?.[0]?.status) ? 4000 : false,
  });
  const request = useMutation(
    trpc.scan.request.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.scan.list.queryKey({ repositoryId: repoId }),
        }),
    }),
  );

  if (repo.isPending) return <p className="muted">Loading repository</p>;
  if (repo.isError) {
    return <p className="notice notice--bad">{repo.error.message}</p>;
  }

  const [latest, ...older] = scans.data ?? [];
  const busy = request.isPending || isActive(latest?.status);

  return (
    <>
      <Link className="app-link" href="/dashboard">
        All repositories
      </Link>
      <div className="title-row">
        <h1 className="app-title">{repo.data.fullName}</h1>
        <button
          type="button"
          className="app-btn app-btn--main"
          disabled={busy}
          onClick={() => request.mutate({ repositoryId: repoId })}
        >
          {busy ? "Scanning" : "Scan again"}
        </button>
      </div>
      {request.isError ? (
        <p className="notice notice--bad" role="alert">
          {request.error.message}
        </p>
      ) : null}

      <section className="section" aria-labelledby="scan-title">
        <h2 className="app-heading" id="scan-title">
          Security scan
        </h2>
        {scans.isError ? (
          <p className="notice notice--bad">{scans.error.message}</p>
        ) : null}
        {latest ? <ScanReport key={latest.id} scanId={latest.id} /> : null}
        {scans.isSuccess && !latest ? (
          <p className="muted">This repository has no scan yet.</p>
        ) : null}
      </section>

      <Pulls repoId={repoId} autoReview={repo.data.autoReview} />

      {older.length ? (
        <section className="section" aria-labelledby="history-title">
          <h2 className="app-heading" id="history-title">
            Earlier scans
          </h2>
          <ul className="rows panel">
            {older.map((scan) => (
              <li className="row" key={scan.id}>
                <div className="row__main">
                  <Link
                    className="row__title"
                    href={`/repos/${repoId}/scans/${scan.id}`}
                  >
                    {formatDate(scan.createdAt)}
                  </Link>
                  <p className="muted mono">{scan.commitSha?.slice(0, 7)}</p>
                </div>
                {scan.status === "FAILED" ? (
                  <span className="bad">Failed</span>
                ) : (
                  <SeverityCounts findings={scan.findings} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Pulls({ repoId, autoReview }: { repoId: string; autoReview: boolean }) {
  const trpc = useTRPC();
  const pulls = useQuery(trpc.pr.list.queryOptions({ repositoryId: repoId }));

  return (
    <section className="section" aria-labelledby="pulls-title">
      <h2 className="app-heading" id="pulls-title">
        Open pull requests
      </h2>
      <p className="muted">
        {autoReview
          ? "New and updated pull requests are reviewed automatically."
          : "Automatic reviews are off, because Falcon could not add a webhook. You can still start a review yourself."}
      </p>
      {pulls.isPending ? <p className="muted">Loading pull requests</p> : null}
      {pulls.isError ? (
        <p className="notice notice--bad">{pulls.error.message}</p>
      ) : null}
      {pulls.data?.length === 0 ? (
        <p className="muted">There are no open pull requests.</p>
      ) : null}
      {pulls.data?.length ? (
        <ul className="rows panel">
          {pulls.data.map((pr) => (
            <li className="row" key={pr.id}>
              <div className="row__main">
                <Link
                  className="row__title"
                  href={`/repos/${repoId}/pulls/${pr.id}`}
                >
                  {pr.title}
                </Link>
                <p className="muted">
                  #{pr.number} by {pr.author}
                  {pr.draft ? ", draft" : ""}
                </p>
              </div>
              <RiskTag score={pr.riskScore} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
