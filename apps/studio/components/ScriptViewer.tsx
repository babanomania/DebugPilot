"use client";

import { useState } from "react";

export function ScriptViewer({
  deterministicScript,
  refinedScript
}: {
  deterministicScript: string | null;
  refinedScript: string | null;
}) {
  const [variant, setVariant] = useState<"refined" | "deterministic">("refined");
  const [copied, setCopied] = useState(false);

  const script = variant === "refined" ? refinedScript ?? deterministicScript : deterministicScript;

  async function handleCopy() {
    if (!script) return;
    await navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (!deterministicScript) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No script generated yet.</p>;
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="inline-flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-600">
          {(["refined", "deterministic"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setVariant(option)}
              data-testid={`script-variant-${option}`}
              className={
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors " +
                (variant === option
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700")
              }
            >
              {option === "refined" ? "Refined" : "Deterministic"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600
            hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <pre className="max-h-96 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
        <code>{script}</code>
      </pre>
    </div>
  );
}
