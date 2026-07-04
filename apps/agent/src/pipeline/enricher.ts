import { gunzipSync } from "node:zlib";
import { z } from "zod";
import {
  BreadcrumbSchema,
  ConsoleEntrySchema,
  ErrorTriggerSchema,
  NetworkEntrySchema
} from "@debugpilot/shared";
import type { ConsoleEntry, ErrorTrigger, NetworkEntry } from "@debugpilot/shared";
import { fetchBlobUrl } from "../ingestClient.js";

export interface ReportForEnrichment {
  id: string;
  breadcrumbs: unknown;
  network: unknown;
  console: unknown;
  trigger: unknown;
}

export interface TimelineLine {
  /** 1-based citation index — the Reporter node cites these, never invents its own. */
  line: number;
  timestamp: number;
  kind: "breadcrumb" | "network" | "console" | "trigger";
  text: string;
}

export interface SessionStats {
  breadcrumbCount: number;
  networkCount: number;
  networkFailureCount: number;
  consoleErrorCount: number;
  /** null when the report has no replay blob (silent mode / metadata-only). */
  replayEventCount: number | null;
  durationMs: number;
}

export interface EnrichedTimeline {
  timeline: TimelineLine[];
  stats: SessionStats;
}

export interface EnricherDeps {
  fetchBlobUrl: (reportId: string) => Promise<string | null>;
  fetchBlobBytes: (url: string) => Promise<ArrayBuffer>;
}

const defaultDeps: EnricherDeps = {
  fetchBlobUrl,
  fetchBlobBytes: async (url) => (await fetch(url)).arrayBuffer()
};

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
 * Fetch the replay blob (if any) and build the single derived artifact later
 * LLM nodes are allowed to see (CLAUDE.md §7: "never send raw replay events
 * to the LLM — send the derived timeline summary"). Only a count is kept
 * from the blob; the events themselves never leave this function.
 */
export async function buildEnrichedTimeline(
  report: ReportForEnrichment,
  deps: EnricherDeps = defaultDeps
): Promise<EnrichedTimeline> {
  const breadcrumbs = z.array(BreadcrumbSchema).parse(report.breadcrumbs);
  const network = z.array(NetworkEntrySchema).parse(report.network);
  const consoleEntries = z.array(ConsoleEntrySchema).parse(report.console);
  const trigger = ErrorTriggerSchema.parse(report.trigger);

  const unsorted: Array<Omit<TimelineLine, "line">> = [
    ...breadcrumbs.map((b) => ({
      timestamp: b.timestamp,
      kind: "breadcrumb" as const,
      text: b.label
    })),
    ...network.map((n) => ({
      timestamp: n.timestamp,
      kind: "network" as const,
      text: formatNetwork(n)
    })),
    ...consoleEntries.map((c) => ({
      timestamp: c.timestamp,
      kind: "console" as const,
      text: formatConsole(c)
    })),
    { timestamp: trigger.timestamp, kind: "trigger" as const, text: formatTrigger(trigger) }
  ];

  unsorted.sort((a, b) => a.timestamp - b.timestamp);
  const timeline: TimelineLine[] = unsorted.map((entry, index) => ({ ...entry, line: index + 1 }));

  let replayEventCount: number | null = null;
  const blobUrl = await deps.fetchBlobUrl(report.id);
  if (blobUrl) {
    const compressed = await deps.fetchBlobBytes(blobUrl);
    const decompressed = gunzipSync(Buffer.from(compressed));
    const events: unknown = JSON.parse(decompressed.toString("utf-8"));
    replayEventCount = Array.isArray(events) ? events.length : null;
  }

  const firstTimestamp = timeline[0]?.timestamp ?? trigger.timestamp;

  const stats: SessionStats = {
    breadcrumbCount: breadcrumbs.length,
    networkCount: network.length,
    networkFailureCount: network.filter((n) => n.failed).length,
    consoleErrorCount: consoleEntries.filter((c) => c.level === "error").length,
    replayEventCount,
    durationMs: trigger.timestamp - firstTimestamp
  };

  return { timeline, stats };
}
