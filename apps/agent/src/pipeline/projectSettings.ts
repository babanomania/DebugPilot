import { eq } from "drizzle-orm";
import { db, projects } from "../db.js";
import { env } from "../env.js";

export interface ProjectSettings {
  conversionCriticalRoutes: string[];
  slackWebhookUrl: string | undefined;
  verificationMinSessions: number;
  verificationMinHours: number;
}

/**
 * Per-project overrides set in studio (PLAN.md §5.6), falling back to the
 * env-var defaults (CLAUDE.md §7) when a project hasn't configured its own —
 * the env vars remain the global default, not a second source of truth.
 */
export async function fetchProjectSettings(projectId: string): Promise<ProjectSettings> {
  const [project] = await db
    .select({
      conversionCriticalRoutes: projects.conversionCriticalRoutes,
      slackWebhookUrl: projects.slackWebhookUrl,
      verificationMinSessions: projects.verificationMinSessions,
      verificationMinHours: projects.verificationMinHours
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  return {
    conversionCriticalRoutes:
      project?.conversionCriticalRoutes && project.conversionCriticalRoutes.length > 0
        ? project.conversionCriticalRoutes
        : env.conversionCriticalRoutes,
    slackWebhookUrl: project?.slackWebhookUrl ?? env.slackWebhookUrl,
    verificationMinSessions: project?.verificationMinSessions ?? env.verificationMinSessions,
    verificationMinHours: project?.verificationMinHours ?? env.verificationMinHours
  };
}
