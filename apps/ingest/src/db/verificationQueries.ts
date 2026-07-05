import { and, eq, gte } from "drizzle-orm";
import { isVersionAtLeast } from "@debugpilot/shared";
import { db } from "./client.js";
import { heartbeats, reports } from "./schema.js";

/**
 * Counts qualifying traffic since `since`: heartbeats (content-free session
 * pings, PLAN.md §6.1) and reports both count as "a session". Shared between
 * apps/agent's verification cron (CLAUDE.md §6) and apps/studio's fix_pending
 * progress display so both read the exact same number, never two
 * independently-drifting implementations of the same rule.
 *
 * Version comparison isn't SQL-sortable for arbitrary version strings
 * ("2.4.10" sorts before "2.4.9" lexicographically), so qualifying rows are
 * fetched and filtered in application code via isVersionAtLeast.
 */
export async function countQualifyingSessions(
  projectId: string,
  fixVersion: string,
  since: Date
): Promise<number> {
  const [heartbeatRows, reportRows] = await Promise.all([
    db
      .select({ appVersion: heartbeats.appVersion })
      .from(heartbeats)
      .where(and(eq(heartbeats.projectId, projectId), gte(heartbeats.createdAt, since))),
    db
      .select({ appVersion: reports.appVersion })
      .from(reports)
      .where(and(eq(reports.projectId, projectId), gte(reports.receivedAt, since)))
  ]);

  const appVersions = [...heartbeatRows, ...reportRows]
    .map((row) => row.appVersion)
    .filter((appVersion): appVersion is string => Boolean(appVersion));

  return appVersions.filter((appVersion) => isVersionAtLeast(appVersion, fixVersion)).length;
}
