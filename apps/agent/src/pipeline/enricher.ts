import { gunzipSync } from "node:zlib";
import { z } from "zod";
import {
  BreadcrumbSchema,
  ConsoleEntrySchema,
  ErrorTriggerSchema,
  NetworkEntrySchema,
  buildTimeline,
  type TimelineLine
} from "@debugpilot/shared";
import { fetchBlobUrl } from "../ingestClient.js";

export interface ReportForEnrichment {
  id: string;
  breadcrumbs: unknown;
  network: unknown;
  console: unknown;
  trigger: unknown;
}

export type { TimelineLine };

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

  const timeline = buildTimeline({ breadcrumbs, network, console: consoleEntries, trigger });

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
