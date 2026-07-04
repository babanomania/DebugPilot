"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

export function LoginForm() {
  const searchParams = useSearchParams();
  const hasError = searchParams.get("error") === "invalid_or_expired";

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    try {
      const response = await fetch("/api/auth/request-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email })
      });
      setStatus(response.ok ? "sent" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-slate-700 dark:bg-slate-800">
      <h1 className="text-lg font-bold text-slate-900 dark:text-white">DebugPilot Studio</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Sign in with a magic link — no password needed.
      </p>

      {hasError && (
        <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
          That link is invalid or has expired. Request a new one below.
        </div>
      )}

      {status === "sent" ? (
        <div
          data-testid="magic-link-sent"
          className="mt-5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
        >
          Check your email for a sign-in link.{" "}
          <span className="text-emerald-700/80 dark:text-emerald-400/80">
            (Dev mode: the link is logged to the studio server console instead of sent.)
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <label htmlFor="email" className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Email</span>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm
                focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30
                dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
          <button
            type="submit"
            disabled={status === "sending"}
            className="inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm
              font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus:outline-none
              focus:ring-2 focus:ring-indigo-500/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === "sending" ? "Sending…" : "Send magic link"}
          </button>
          {status === "error" && (
            <p className="text-sm text-red-600 dark:text-red-400">
              Something went wrong sending the link. Try again.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
