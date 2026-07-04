"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function MarkFixedForm({
  issueId,
  currentFixVersion
}: {
  issueId: string;
  currentFixVersion: string | null;
}) {
  const router = useRouter();
  const [fixVersion, setFixVersion] = useState(currentFixVersion ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    try {
      const response = await fetch(`/api/issues/${issueId}/fix-pending`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fixVersion })
      });
      if (!response.ok) {
        setStatus("error");
        return;
      }
      setStatus("idle");
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <label htmlFor="fixVersion" className="text-sm text-slate-600 dark:text-slate-300">
        Mark fixed in version
      </label>
      <input
        id="fixVersion"
        value={fixVersion}
        onChange={(e) => setFixVersion(e.target.value)}
        placeholder="1.1.0"
        required
        className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 shadow-sm
          focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30
          dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
      />
      <button
        type="submit"
        disabled={status === "saving"}
        data-testid="mark-fixed-submit"
        className="rounded-lg bg-indigo-600 px-3 py-1 text-sm font-semibold text-white shadow-sm
          transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status === "saving" ? "Saving…" : "Mark fixed"}
      </button>
      {status === "error" && <span className="text-sm text-red-600 dark:text-red-400">Failed to save.</span>}
    </form>
  );
}
