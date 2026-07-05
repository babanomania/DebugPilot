"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  projectId: string;
  apiKey: string;
  conversionCriticalRoutes: string[];
  slackWebhookUrl: string | null;
  verificationMinSessions: number | null;
  verificationMinHours: number | null;
}

const inputStyles =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm " +
  "focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 " +
  "dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";

export function ProjectSettingsForm({
  projectId,
  apiKey,
  conversionCriticalRoutes,
  slackWebhookUrl,
  verificationMinSessions,
  verificationMinHours
}: Props) {
  const router = useRouter();
  const [routesText, setRoutesText] = useState(conversionCriticalRoutes.join("\n"));
  const [webhookUrl, setWebhookUrl] = useState(slackWebhookUrl ?? "");
  const [minSessions, setMinSessions] = useState(String(verificationMinSessions ?? ""));
  const [minHours, setMinHours] = useState(String(verificationMinHours ?? ""));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const [currentApiKey, setCurrentApiKey] = useState(apiKey);
  const [rotateStatus, setRotateStatus] = useState<"idle" | "rotating" | "error">("idle");

  async function handleCopyKey() {
    await navigator.clipboard.writeText(currentApiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function handleRotateKey() {
    if (
      !window.confirm(
        "Rotate this project's API key? The old key stops working immediately — any SDK deployments using it will need the new key."
      )
    ) {
      return;
    }
    setRotateStatus("rotating");
    try {
      const response = await fetch(`/api/projects/${projectId}/rotate-key`, { method: "POST" });
      if (!response.ok) {
        setRotateStatus("error");
        return;
      }
      const body = (await response.json()) as { apiKey: string };
      setCurrentApiKey(body.apiKey);
      setRotateStatus("idle");
    } catch {
      setRotateStatus("error");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    try {
      const response = await fetch(`/api/projects/${projectId}/settings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversionCriticalRoutes: routesText
            .split("\n")
            .map((r) => r.trim())
            .filter(Boolean),
          slackWebhookUrl: webhookUrl.trim() || null,
          verificationMinSessions: minSessions.trim() ? Number(minSessions) : null,
          verificationMinHours: minHours.trim() ? Number(minHours) : null
        })
      });
      if (!response.ok) {
        setStatus("error");
        return;
      }
      setStatus("saved");
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div className="space-y-1.5">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Project API key</span>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
            {currentApiKey}
          </code>
          <button
            type="button"
            onClick={handleCopyKey}
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-slate-600
              hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
          <button
            type="button"
            onClick={handleRotateKey}
            disabled={rotateStatus === "rotating"}
            data-testid="rotate-api-key"
            className="rounded-lg border border-red-300 px-2.5 py-2 text-xs font-medium text-red-600
              hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50
              dark:border-red-900 dark:text-red-400 dark:hover:bg-red-900/20"
          >
            {rotateStatus === "rotating" ? "Rotating…" : "Rotate"}
          </button>
        </div>
        {rotateStatus === "error" && (
          <span className="text-sm text-red-600 dark:text-red-400">Failed to rotate key.</span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Conversion-critical routes (one normalized route per line, e.g. <code>/policy/:id</code>)
          </span>
          <textarea
            value={routesText}
            onChange={(e) => setRoutesText(e.target.value)}
            rows={4}
            className={inputStyles}
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Slack webhook URL</span>
          <input
            type="url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://hooks.slack.com/services/..."
            className={inputStyles}
          />
        </label>

        <div className="grid grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Verification: min sessions
            </span>
            <input
              type="number"
              min={1}
              value={minSessions}
              onChange={(e) => setMinSessions(e.target.value)}
              placeholder="50"
              className={inputStyles}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Verification: min hours
            </span>
            <input
              type="number"
              min={1}
              value={minHours}
              onChange={(e) => setMinHours(e.target.value)}
              placeholder="72"
              className={inputStyles}
            />
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={status === "saving"}
            data-testid="save-settings"
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm
              font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500
              disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === "saving" ? "Saving…" : "Save settings"}
          </button>
          {status === "saved" && <span className="text-sm text-emerald-600 dark:text-emerald-400">Saved.</span>}
          {status === "error" && <span className="text-sm text-red-600 dark:text-red-400">Failed to save.</span>}
        </div>
      </form>
    </div>
  );
}
