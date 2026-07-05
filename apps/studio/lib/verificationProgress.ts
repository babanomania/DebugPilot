import { eq } from "drizzle-orm";
import { DEFAULT_VERIFICATION_MIN_HOURS, DEFAULT_VERIFICATION_MIN_SESSIONS } from "@debugpilot/shared";
import { countQualifyingSessions } from "@debugpilot/ingest/db/verification";
import { db, projects } from "./db";

export interface VerificationProgress {
  qualifyingSessionCount: number;
  requiredSessionCount: number;
  elapsedHours: number;
  requiredHours: number;
}

/**
 * Mirrors apps/agent's runVerificationSweep math exactly (same
 * countQualifyingSessions query, same project-settings fallback order) so
 * this progress display can never show a different number than what the
 * cron is actually enforcing (CLAUDE.md §6, PLAN.md §6.4).
 */
export async function fetchVerificationProgress(issue: {
  projectId: string;
  fixVersion: string;
  fixPendingAt: Date;
}): Promise<VerificationProgress> {
  const [project] = await db
    .select({
      verificationMinSessions: projects.verificationMinSessions,
      verificationMinHours: projects.verificationMinHours
    })
    .from(projects)
    .where(eq(projects.id, issue.projectId))
    .limit(1);

  const requiredSessionCount = project?.verificationMinSessions ?? DEFAULT_VERIFICATION_MIN_SESSIONS;
  const requiredHours = project?.verificationMinHours ?? DEFAULT_VERIFICATION_MIN_HOURS;

  const qualifyingSessionCount = await countQualifyingSessions(
    issue.projectId,
    issue.fixVersion,
    issue.fixPendingAt
  );
  const elapsedHours = (Date.now() - issue.fixPendingAt.getTime()) / (1000 * 60 * 60);

  return { qualifyingSessionCount, requiredSessionCount, elapsedHours, requiredHours };
}
