import { and, eq, lt } from "drizzle-orm";
import { db } from "./db/client.js";
import { reports } from "./db/schema.js";
import { env } from "./env.js";

/**
 * Deletes two-phase uploads that never completed (client crashed/closed the tab
 * mid-upload) after `orphanMaxAgeMs` (PLAN.md §3.3). These rows have no linked blob
 * and no downstream value — silent-mode (metadata-only) reports are marked "complete"
 * immediately (see routes/reports.ts) so they're never swept as orphans.
 */
export async function sweepOrphanReports(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - env.orphanMaxAgeMs);

  const deleted = await db
    .delete(reports)
    .where(and(eq(reports.status, "pending_blob"), lt(reports.receivedAt, cutoff)))
    .returning({ id: reports.id });

  return deleted.length;
}
