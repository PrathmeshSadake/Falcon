"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { DiffView } from "./diff-view";
import { isActive } from "./format";
import { RiskTag } from "./tags";

export function PullView({ prId }: { prId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const pull = useQuery({
    ...trpc.pr.byId.queryOptions({ id: prId }),
    refetchInterval: (query) =>
      isActive(query.state.data?.review?.status) ? 3000 : false,
  });
  const files = useQuery(trpc.pr.files.queryOptions({ id: prId }));
  const request = useMutation(
    trpc.pr.requestReview.mutationOptions({
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.pr.byId.queryKey({ id: prId }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.pr.files.queryKey({ id: prId }),
          }),
        ]),
    }),
  );

  if (pull.isPending) return <p className="muted">Loading pull request</p>;
  if (pull.isError) {
    return <p className="notice notice--bad">{pull.error.message}</p>;
  }

  const { review, repository, ...pr } = pull.data;
  const busy = request.isPending || isActive(review?.status);

  return (
    <>
      <Link className="app-link" href={`/repos/${repository.id}`}>
        {repository.fullName}
      </Link>
      <div className="title-row">
        <h1 className="app-title">{pr.title}</h1>
        <button
          type="button"
          className="app-btn app-btn--main"
          disabled={busy}
          onClick={() => request.mutate({ id: prId })}
        >
          {busy ? "Reviewing" : review ? "Review again" : "Review and comment"}
        </button>
      </div>
      <p className="muted">
        <a href={pr.htmlUrl} target="_blank" rel="noreferrer">
          #{pr.number}
        </a>{" "}
        by {pr.author}, {pr.headRef} into {pr.baseRef}. A review also posts
        comments on GitHub.
      </p>

      {request.isError ? (
        <p className="notice notice--bad" role="alert">
          {request.error.message}
        </p>
      ) : null}
      {review?.status === "FAILED" ? (
        <p className="notice notice--bad">Review failed: {review.error}</p>
      ) : null}

      {review?.summary ? (
        <section className="section stack">
          <RiskTag score={review.riskScore} />
          <p className="prewrap">{review.summary}</p>
          {review.outdated ? (
            <p className="muted">
              This review is for {review.commitSha.slice(0, 7)}. The pull request
              has newer commits.
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="section stack" aria-label="Changed files">
        {files.isPending ? <p className="muted">Loading the diff</p> : null}
        {files.isError ? (
          <p className="notice notice--bad">{files.error.message}</p>
        ) : null}
        {files.data?.map((file) => (
          <DiffView
            key={file.filename}
            filename={file.filename}
            patch={file.patch}
            issues={review?.issues.filter((i) => i.filePath === file.filename) ?? []}
          />
        ))}
      </section>
    </>
  );
}
