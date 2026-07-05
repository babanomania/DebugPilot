import { desc, eq } from "drizzle-orm";
import { db, issueReports, issues, reports, traceEvents } from "./db";
import { buildReportTimeline, type TimelineLine } from "./timeline";
import { fetchVerificationProgress, type VerificationProgress } from "./verificationProgress";

export interface ReproStep {
  step: number;
  description: string;
  timelineLine: number;
}

export interface AttachedReport {
  id: string;
  createdAt: Date;
  appVersion: string | null;
  userId: string | null;
}

export interface TraceEventRow {
  id: string;
  node: string;
  status: string;
  durationMs: number | null;
  createdAt: Date;
}

export interface IssueDetail {
  issue: typeof issues.$inferSelect;
  attachedReports: AttachedReport[];
  /** The most recently attached report — its timeline is what the current summary/reproSteps/scripts were derived from. */
  latestReportId: string | null;
  timeline: TimelineLine[];
  traceEvents: TraceEventRow[];
  /** Only set while the issue is fix_pending — same shape apps/agent's cron evaluates (PLAN.md §6.4). */
  verificationProgress: VerificationProgress | null;
}

export async function fetchIssueDetail(issueId: string): Promise<IssueDetail | null> {
  const [issue] = await db.select().from(issues).where(eq(issues.id, issueId)).limit(1);
  if (!issue) return null;

  const attachedReports = await db
    .select({
      id: reports.id,
      createdAt: reports.createdAt,
      appVersion: reports.appVersion,
      userId: reports.userId
    })
    .from(issueReports)
    .innerJoin(reports, eq(issueReports.reportId, reports.id))
    .where(eq(issueReports.issueId, issueId))
    .orderBy(desc(reports.createdAt));

  const latestReportId = attachedReports[0]?.id ?? null;

  let timeline: TimelineLine[] = [];
  let traceEventRows: TraceEventRow[] = [];

  if (latestReportId) {
    const [latestReport] = await db
      .select()
      .from(reports)
      .where(eq(reports.id, latestReportId))
      .limit(1);

    if (latestReport) {
      timeline = buildReportTimeline(latestReport);
    }

    traceEventRows = await db
      .select({
        id: traceEvents.id,
        node: traceEvents.node,
        status: traceEvents.status,
        durationMs: traceEvents.durationMs,
        createdAt: traceEvents.createdAt
      })
      .from(traceEvents)
      .where(eq(traceEvents.reportId, latestReportId))
      .orderBy(traceEvents.createdAt);
  }

  const verificationProgress =
    issue.state === "fix_pending" && issue.fixVersion && issue.fixPendingAt
      ? await fetchVerificationProgress({
          projectId: issue.projectId,
          fixVersion: issue.fixVersion,
          fixPendingAt: issue.fixPendingAt
        })
      : null;

  return {
    issue,
    attachedReports,
    latestReportId,
    timeline,
    traceEvents: traceEventRows,
    verificationProgress
  };
}
