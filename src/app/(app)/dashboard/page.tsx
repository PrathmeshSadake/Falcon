import type { Metadata } from "next";
import { ConnectRepo } from "@/components/app/connect-repo";
import { ConnectedRepos } from "@/components/app/connected-repos";

export const metadata: Metadata = { title: "Repositories | Falcon" };

export default function DashboardPage() {
  return (
    <>
      <h1 className="app-title">Repositories</h1>
      <ConnectedRepos />
      <ConnectRepo />
    </>
  );
}
