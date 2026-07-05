import { and, eq, isNotNull } from "drizzle-orm";
import type { IssueNotification } from "@debugpilot/shared";
import { countQualifyingSessions } from "@debugpilot/ingest/db/verification";
import { db, issues } from "../db.js";
import { fetchProjectSettings } from "./projectSettings.js";
import { buildStudioIssueUrl, sendSlackNotification } from "./router.js";

export interface FixPendingIssue {
  issueId: string;
  projectId: string;
  fixVersion: string;
  fixPendingAt: Date;
  layer: string | null;
  severity: string | null;
  summary: string | null;
}

export interface VerificationOutcome {
  issueId: string;
  verified: boolean;
  qualifyingSessionCount: number;
  requiredSessionCount: number;
  elapsedHours: number;
  requiredHours: number;
}

/**
 * Issues currently awaiting verification. A `fix_pending` issue that
 * recurs is reopened immediately and reactively by the deduper
 * (attachOrCreateIssue) the moment a matching report lands — so by
 * construction, anything this query finds still sitting in `fix_pending`
 * has had zero recurrences since it was marked fixed (CLAUDE.md §6).
 */
export async function fetchFixPendingIssues(): Promise<FixPendingIssue[]> {
  const rows = await db
    .select({
      issueId: issues.id,
      projectId: issues.projectId,
      fixVersion: issues.fixVersion,
      fixPendingAt: issues.fixPendingAt,
      layer: issues.layer,
      severity: issues.severity,
      summary: issues.summary
    })
    .from(issues)
    .where(
      and(eq(issues.state, "fix_pending"), isNotNull(issues.fixVersion), isNotNull(issues.fixPendingAt))
    );

  return rows.map((row) => ({
    issueId: row.issueId,
    projectId: row.projectId,
    fixVersion: row.fixVersion!,
    fixPendingAt: row.fixPendingAt!,
    layer: row.layer,
    severity: row.severity,
    summary: row.summary
  }));
}

function buildVerifiedNotification(issue: FixPendingIssue): IssueNotification {
  return {
    issueId: issue.issueId,
    projectId: issue.projectId,
    event: "verified_fixed",
    layer: issue.layer ?? "unclassified",
    severity: issue.severity ?? "unclassified",
    summary: issue.summary ?? `Verified fixed in ${issue.fixVersion}`,
    studioUrl: buildStudioIssueUrl(issue.projectId, issue.issueId)
  };
}

/**
 * The verification cron (CLAUDE.md §6, PLAN.md §6.2): for every issue still
 * sitting in fix_pending, check whether enough time has elapsed and enough
 * clean traffic has been observed on appVersion >= fixVersion to call it
 * verified_fixed. Designed to be invoked either from a periodic in-process
 * timer (apps/agent/src/index.ts) or a standalone script
 * (apps/agent/src/scripts/runVerificationSweep.ts) for direct/CI invocation.
 */
export async function runVerificationSweep(now: Date = new Date()): Promise<VerificationOutcome[]> {
  const candidates = await fetchFixPendingIssues();
  const outcomes: VerificationOutcome[] = [];

  for (const issue of candidates) {
    const settings = await fetchProjectSettings(issue.projectId);
    const elapsedHours = (now.getTime() - issue.fixPendingAt.getTime()) / (1000 * 60 * 60);
    const qualifyingSessionCount = await countQualifyingSessions(
      issue.projectId,
      issue.fixVersion,
      issue.fixPendingAt
    );

    // verificationMinHours <= 0 explicitly disables the time gate (test
    // config uses "window=0") rather than relying on elapsedHours >= 0,
    // which can be a hair negative from Date-precision rounding when
    // fixPendingAt and `now` land in the same instant.
    const verified =
      (settings.verificationMinHours <= 0 || elapsedHours >= settings.verificationMinHours) &&
      qualifyingSessionCount >= settings.verificationMinSessions;

    if (verified) {
      await db
        .update(issues)
        .set({ state: "verified_fixed", updatedAt: now })
        .where(eq(issues.id, issue.issueId));

      await sendSlackNotification(buildVerifiedNotification(issue), settings.slackWebhookUrl);
    }

    outcomes.push({
      issueId: issue.issueId,
      verified,
      qualifyingSessionCount,
      requiredSessionCount: settings.verificationMinSessions,
      elapsedHours,
      requiredHours: settings.verificationMinHours
    });
  }

  return outcomes;
}
