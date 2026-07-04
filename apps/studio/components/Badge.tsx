import type { ReactNode } from "react";

const COLOR_CLASSES = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-700/50 dark:text-slate-300",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  indigo: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  red: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
} as const;

export type BadgeColor = keyof typeof COLOR_CLASSES;

export function Badge({ children, color = "slate" }: { children: ReactNode; color?: BadgeColor }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_CLASSES[color]}`}>
      {children}
    </span>
  );
}

const STATE_COLORS: Record<string, BadgeColor> = {
  open: "blue",
  triaged: "indigo",
  fix_pending: "amber",
  verified_fixed: "emerald",
  reopened: "red"
};

export function StateBadge({ state }: { state: string }) {
  return <Badge color={STATE_COLORS[state] ?? "slate"}>{state.replace("_", " ")}</Badge>;
}

const SEVERITY_COLORS: Record<string, BadgeColor> = {
  critical: "red",
  high: "amber",
  medium: "blue",
  low: "slate",
  unclassified: "slate"
};

export function SeverityBadge({ severity }: { severity: string | null }) {
  if (!severity) return <Badge color="slate">—</Badge>;
  return <Badge color={SEVERITY_COLORS[severity] ?? "slate"}>{severity}</Badge>;
}

export function LayerBadge({ layer }: { layer: string | null }) {
  if (!layer) return <Badge color="slate">—</Badge>;
  return <Badge color="slate">{layer.replace("_", " ")}</Badge>;
}
