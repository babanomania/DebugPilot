import { eq } from "drizzle-orm";
import { db, issueReports, reports } from "../db.js";

export interface ReportMetaForBlastRadius {
  userId: string | null;
  createdAt: Date;
}

export interface BlastRadiusResult {
  distinctUserCount: number;
  totalReportCount: number;
  last24hCount: number;
  previous24hCount: number;
  /** last24h / previous24h; Infinity if there was zero in the prior window but some now, 0 if both are 0. */
  growthRatio: number;
  isConversionCriticalRoute: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Blast radius per CLAUDE.md §7: distinct users, conversion-critical route
 * membership, 24h growth. There's no project-settings table yet for
 * per-project critical routes (out of scope for Phase 4 — see PLAN.md), so
 * the critical-route list is env-configured (CONVERSION_CRITICAL_ROUTES)
 * rather than per-project until that config surface exists.
 */
export function computeBlastRadius(
  reportsMeta: ReportMetaForBlastRadius[],
  normalizedEndpoint: string | undefined,
  criticalRoutes: string[],
  now: Date = new Date()
): BlastRadiusResult {
  const distinctUsers = new Set(
    reportsMeta.map((r) => r.userId).filter((id): id is string => Boolean(id))
  );

  const last24hCutoff = now.getTime() - DAY_MS;
  const previous24hCutoff = now.getTime() - 2 * DAY_MS;

  const last24h = reportsMeta.filter((r) => r.createdAt.getTime() > last24hCutoff);
  const previous24h = reportsMeta.filter(
    (r) => r.createdAt.getTime() > previous24hCutoff && r.createdAt.getTime() <= last24hCutoff
  );

  const growthRatio =
    previous24h.length === 0
      ? last24h.length > 0
        ? Number.POSITIVE_INFINITY
        : 0
      : last24h.length / previous24h.length;

  return {
    distinctUserCount: distinctUsers.size,
    totalReportCount: reportsMeta.length,
    last24hCount: last24h.length,
    previous24hCount: previous24h.length,
    growthRatio,
    isConversionCriticalRoute: normalizedEndpoint
      ? criticalRoutes.includes(normalizedEndpoint)
      : false
  };
}

export async function fetchReportsMetaForIssue(issueId: string): Promise<ReportMetaForBlastRadius[]> {
  const rows = await db
    .select({ userId: reports.userId, createdAt: reports.createdAt })
    .from(issueReports)
    .innerJoin(reports, eq(issueReports.reportId, reports.id))
    .where(eq(issueReports.issueId, issueId));
  return rows;
}
