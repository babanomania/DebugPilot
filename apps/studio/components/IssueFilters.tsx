"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

const STATES = ["open", "triaged", "fix_pending", "verified_fixed", "reopened"];
const LAYERS = ["frontend", "backend", "third_party", "user_env", "unclassified"];
const SEVERITIES = ["critical", "high", "medium", "low", "unclassified"];

const selectStyles =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 shadow-sm " +
  "focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 " +
  "dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200";

export function IssueFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        aria-label="Filter by state"
        className={selectStyles}
        value={searchParams.get("state") ?? ""}
        onChange={(e) => setParam("state", e.target.value)}
      >
        <option value="">All states</option>
        {STATES.map((state) => (
          <option key={state} value={state}>
            {state.replace("_", " ")}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by layer"
        className={selectStyles}
        value={searchParams.get("layer") ?? ""}
        onChange={(e) => setParam("layer", e.target.value)}
      >
        <option value="">All layers</option>
        {LAYERS.map((layer) => (
          <option key={layer} value={layer}>
            {layer.replace("_", " ")}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by severity"
        className={selectStyles}
        value={searchParams.get("severity") ?? ""}
        onChange={(e) => setParam("severity", e.target.value)}
      >
        <option value="">All severities</option>
        {SEVERITIES.map((severity) => (
          <option key={severity} value={severity}>
            {severity}
          </option>
        ))}
      </select>
    </div>
  );
}
