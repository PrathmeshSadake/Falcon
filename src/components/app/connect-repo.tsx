"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";

const VISIBLE = 30;
const FULL_NAME = /^[\w.-]+\/[\w.-]+$/;

export function ConnectRepo() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const github = useQuery(trpc.repo.listGithub.queryOptions());
  const connected = useQuery(trpc.repo.listConnected.queryOptions());
  const connect = useMutation(
    trpc.repo.connect.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.repo.listConnected.queryKey(),
        });
        router.push(`/repos/${id}`);
      },
    }),
  );

  const term = search
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/(\.git)?\/?$/, "");
  const connectedIds = new Set(connected.data?.map((r) => r.githubId));
  const matches = (github.data ?? []).filter(
    (r) =>
      !connectedIds.has(r.githubId) &&
      r.fullName.toLowerCase().includes(term.toLowerCase()),
  );
  const listed = github.data?.some(
    (r) => r.fullName.toLowerCase() === term.toLowerCase(),
  );

  return (
    <section className="section" aria-labelledby="connect-title">
      <h2 className="app-heading" id="connect-title">
        Connect a repository
      </h2>
      <label className="field">
        <span>Search your repositories, or paste a public GitHub URL</span>
        <input
          type="text"
          value={search}
          placeholder="owner/name"
          autoComplete="off"
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>

      {connect.isError ? (
        <p className="notice notice--bad" role="alert">
          {connect.error.message}
        </p>
      ) : null}
      {github.isPending ? <p className="muted">Loading from GitHub</p> : null}
      {github.isError ? (
        <p className="notice notice--bad">{github.error.message}</p>
      ) : null}

      <ul className="rows panel">
        {FULL_NAME.test(term) && github.isSuccess && !listed ? (
          <li className="row">
            <div className="row__main">
              <p className="row__title">{term}</p>
              <p className="muted">Not in your list</p>
            </div>
            <button
              type="button"
              className="app-btn"
              disabled={connect.isPending}
              onClick={() => connect.mutate({ fullName: term })}
            >
              Connect and scan
            </button>
          </li>
        ) : null}
        {matches.slice(0, VISIBLE).map((repo) => (
          <li className="row" key={repo.githubId}>
            <div className="row__main">
              <p className="row__title">{repo.fullName}</p>
              <p className="muted">
                {repo.private ? "Private" : "Public"}
                {repo.language ? `, ${repo.language}` : ""}
              </p>
            </div>
            <button
              type="button"
              className="app-btn"
              disabled={connect.isPending}
              onClick={() => connect.mutate({ fullName: repo.fullName })}
            >
              {connect.isPending && connect.variables.fullName === repo.fullName
                ? "Connecting"
                : "Connect and scan"}
            </button>
          </li>
        ))}
      </ul>
      {matches.length > VISIBLE ? (
        <p className="muted">
          Showing {VISIBLE} of {matches.length}. Search to narrow the list.
        </p>
      ) : null}
    </section>
  );
}
