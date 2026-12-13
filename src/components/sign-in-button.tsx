"use client";

import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInButton() {
  const errorId = useId();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  async function signIn() {
    setStatus("loading");
    try {
      const result = await authClient.signIn.social({
        provider: "github",
        callbackURL: "/dashboard",
      });
      if (result.error) setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <span className="signin">
      <button
        type="button"
        className="btn"
        onClick={signIn}
        disabled={status === "loading"}
        aria-busy={status === "loading"}
        aria-describedby={status === "error" ? errorId : undefined}
      >
        {status === "loading" ? "Opening GitHub" : "Sign in with GitHub"}
      </button>
      {status === "error" ? (
        <p className="signin__error" id={errorId} role="alert">
          GitHub did not open. Check the OAuth app, then try again.
        </p>
      ) : null}
    </span>
  );
}
