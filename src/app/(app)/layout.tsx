import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/app/sign-out-button";
import { auth } from "@/lib/auth";
import { TRPCReactProvider } from "@/trpc/client";
import "./app.css";

async function SignedIn({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  return (
    <>
      <header className="app-bar">
        <div className="app-bar__inner">
          <Link className="app-bar__mark" href="/dashboard">
            Falcon
          </Link>
          <span className="app-bar__user">{session.user.name}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="app-main">
        <TRPCReactProvider>{children}</TRPCReactProvider>
      </main>
    </>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <Suspense fallback={<p className="app-loading">Loading</p>}>
        <SignedIn>{children}</SignedIn>
      </Suspense>
    </div>
  );
}
