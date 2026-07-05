import { and, eq } from "drizzle-orm";
import { isVersionAtLeast } from "@debugpilot/shared";
import { db, issueReports, issues } from "../db.js";

export interface DeduperInput {
  reportId: string;
  projectId: string;
  appVersion?: string | null;
  signature: string;
}

export interface DeduperResult {
  issueId: string;
  isNewIssue: boolean;
  /** True when this report reopened a fix_pending/verified_fixed issue on a fixed version. */
  regression: boolean;
}

/**
 * Attach-or-create per CLAUDE.md §6: same signature within a project ->
 * attach to the existing issue; no match -> open a new one. Regression
 * detection reopens an issue the dev already marked fixed if a report with
 * the same signature shows up on appVersion >= fixVersion.
 */
export async function attachOrCreateIssue(input: DeduperInput): Promise<DeduperResult> {
  const { reportId, projectId, appVersion, signature } = input;

  const [existing] = await db
    .select()
    .from(issues)
    .where(and(eq(issues.projectId, projectId), eq(issues.signature, signature)))
    .limit(1);

  if (!existing) {
    const [created] = await db
      .insert(issues)
      .values({ projectId, signature, state: "open" })
      .returning();
    if (!created) {
      throw new Error("failed to create issue");
    }
    // onConflictDoNothing on issueReports.reportId (unique): makes a retried
    // triage job idempotent (PLAN.md §7.2, agent crash mid-graph) — if this
    // report was already attached by an earlier attempt, the retry's insert
    // is a no-op instead of creating a duplicate attachment.
    await db.insert(issueReports).values({ issueId: created.id, reportId }).onConflictDoNothing();
    return { issueId: created.id, isNewIssue: true, regression: false };
  }

  const wasFixed = existing.state === "fix_pending" || existing.state === "verified_fixed";
  const regression =
    wasFixed &&
    Boolean(existing.fixVersion) &&
    Boolean(appVersion) &&
    isVersionAtLeast(appVersion!, existing.fixVersion!);

  if (regression) {
    await db
      .update(issues)
      .set({ state: "reopened", regression: true, updatedAt: new Date() })
      .where(eq(issues.id, existing.id));
  }

  await db.insert(issueReports).values({ issueId: existing.id, reportId }).onConflictDoNothing();

  return { issueId: existing.id, isNewIssue: false, regression };
}
