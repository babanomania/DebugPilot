import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db, issueReports, issueStateEnum, issues, reports } from "./db";

type IssueState = (typeof issueStateEnum.enumValues)[number];

export interface IssueListFilters {
  state?: string;
  layer?: string;
  severity?: string;
}

export interface IssueListRow {
  id: string;
  signature: string;
  state: string;
  layer: string | null;
  severity: string | null;
  regression: boolean;
  summary: string | null;
  updatedAt: Date;
  distinctUserCount: number;
  reportCount: number;
  /** Report counts per day, oldest -> newest, for the sparkline. */
  dailyCounts: number[];
}

const SPARKLINE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

function isIssueState(value: string): value is IssueState {
  return (issueStateEnum.enumValues as readonly string[]).includes(value);
}

export async function fetchIssuesList(
  projectId: string,
  filters: IssueListFilters
): Promise<IssueListRow[]> {
  const conditions: SQL[] = [eq(issues.projectId, projectId)];
  if (filters.state && isIssueState(filters.state)) {
    conditions.push(eq(issues.state, filters.state));
  }
  if (filters.layer) {
    conditions.push(eq(issues.layer, filters.layer));
  }
  if (filters.severity) {
    conditions.push(eq(issues.severity, filters.severity));
  }

  const issueRows = await db
    .select()
    .from(issues)
    .where(and(...conditions))
    .orderBy(desc(issues.updatedAt));

  const issueIds = issueRows.map((row) => row.id);
  const linked =
    issueIds.length > 0
      ? await db
          .select({ issueId: issueReports.issueId, userId: reports.userId, createdAt: reports.createdAt })
          .from(issueReports)
          .innerJoin(reports, eq(issueReports.reportId, reports.id))
          .where(inArray(issueReports.issueId, issueIds))
      : [];

  const byIssue = new Map<string, Array<{ userId: string | null; createdAt: Date }>>();
  for (const row of linked) {
    const list = byIssue.get(row.issueId) ?? [];
    list.push({ userId: row.userId, createdAt: row.createdAt });
    byIssue.set(row.issueId, list);
  }

  const now = Date.now();

  return issueRows.map((issue) => {
    const linkedReports = byIssue.get(issue.id) ?? [];
    const distinctUserCount = new Set(
      linkedReports.map((r) => r.userId).filter((id): id is string => Boolean(id))
    ).size;

    const dailyCounts = Array.from({ length: SPARKLINE_DAYS }, (_, i) => {
      const bucketStart = now - (SPARKLINE_DAYS - i) * DAY_MS;
      const bucketEnd = bucketStart + DAY_MS;
      return linkedReports.filter(
        (r) => r.createdAt.getTime() >= bucketStart && r.createdAt.getTime() < bucketEnd
      ).length;
    });

    return {
      id: issue.id,
      signature: issue.signature,
      state: issue.state,
      layer: issue.layer,
      severity: issue.severity,
      regression: issue.regression,
      summary: issue.summary,
      updatedAt: issue.updatedAt,
      distinctUserCount,
      reportCount: linkedReports.length,
      dailyCounts
    };
  });
}
