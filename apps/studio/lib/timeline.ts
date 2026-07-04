import { z } from "zod";
import {
  BreadcrumbSchema,
  ConsoleEntrySchema,
  ErrorTriggerSchema,
  NetworkEntrySchema,
  buildTimeline,
  type TimelineLine
} from "@debugpilot/shared";

export type { TimelineLine };

export interface ReportForTimeline {
  breadcrumbs: unknown;
  network: unknown;
  console: unknown;
  trigger: unknown;
}

/** Re-derives the same timeline apps/agent's enricher built for this report (packages/shared/timeline.ts). */
export function buildReportTimeline(report: ReportForTimeline): TimelineLine[] {
  const breadcrumbs = z.array(BreadcrumbSchema).parse(report.breadcrumbs);
  const network = z.array(NetworkEntrySchema).parse(report.network);
  const consoleEntries = z.array(ConsoleEntrySchema).parse(report.console);
  const trigger = ErrorTriggerSchema.parse(report.trigger);
  return buildTimeline({ breadcrumbs, network, console: consoleEntries, trigger });
}
