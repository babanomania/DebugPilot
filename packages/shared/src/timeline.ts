import type { Breadcrumb } from "./breadcrumb.js";
import type { ConsoleEntry } from "./console.js";
import type { ErrorTrigger } from "./trigger.js";
import type { NetworkEntry } from "./network.js";

export interface TimelineLine {
  /** 1-based citation index — the agent's Reporter node cites these, never invents its own. */
  line: number;
  timestamp: number;
  kind: "breadcrumb" | "network" | "console" | "trigger";
  text: string;
}

export interface TimelineInput {
  breadcrumbs: Breadcrumb[];
  network: NetworkEntry[];
  console: ConsoleEntry[];
  trigger: ErrorTrigger;
}

function formatNetwork(entry: NetworkEntry): string {
  const outcome = entry.failed ? "FAILED" : String(entry.status ?? "?");
  return `${entry.method} ${entry.normalizedUrl} -> ${outcome} (${entry.durationMs}ms)`;
}

function formatConsole(entry: ConsoleEntry): string {
  return `console.${entry.level}: ${entry.args.join(" ")}`;
}

function formatTrigger(trigger: ErrorTrigger): string {
  switch (trigger.kind) {
    case "http":
      return `TRIGGER: HTTP ${trigger.status} on ${trigger.normalizedEndpoint}`;
    case "exception":
      return `TRIGGER: unhandled exception ${trigger.errorName}: ${trigger.message}`;
    case "boundary":
      return `TRIGGER: error boundary caught ${trigger.errorName}: ${trigger.message}`;
    case "manual":
      return `TRIGGER: manual report${trigger.note ? ` - ${trigger.note}` : ""}`;
  }
}

/**
 * Chronological, numbered merge of breadcrumbs/network/console/trigger into a
 * single citable timeline. Shared by apps/agent (Reporter/ScriptGen input —
 * never sees raw replay events, CLAUDE.md §7) and apps/studio (issue detail
 * page / replay viewer scrubber), so the two can't drift apart.
 */
export function buildTimeline(input: TimelineInput): TimelineLine[] {
  const { breadcrumbs, network, console: consoleEntries, trigger } = input;

  const unsorted: Array<Omit<TimelineLine, "line">> = [
    ...breadcrumbs.map((b) => ({ timestamp: b.timestamp, kind: "breadcrumb" as const, text: b.label })),
    ...network.map((n) => ({ timestamp: n.timestamp, kind: "network" as const, text: formatNetwork(n) })),
    ...consoleEntries.map((c) => ({
      timestamp: c.timestamp,
      kind: "console" as const,
      text: formatConsole(c)
    })),
    { timestamp: trigger.timestamp, kind: "trigger" as const, text: formatTrigger(trigger) }
  ];

  unsorted.sort((a, b) => a.timestamp - b.timestamp);
  return unsorted.map((entry, index) => ({ ...entry, line: index + 1 }));
}
