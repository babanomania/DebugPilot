import { z } from "zod";

/**
 * Generic shape the Router node (apps/agent) hands to each webhook sender.
 * v1 only ships a Slack sender, but this shape is provider-agnostic so a
 * Linear/Jira sender can consume the same payload later (CLAUDE.md §7).
 */
export const IssueNotificationSchema = z.object({
  issueId: z.string().uuid(),
  projectId: z.string().uuid(),
  event: z.enum(["issue_created", "regression_reopened", "verified_fixed"]),
  layer: z.string(),
  severity: z.string(),
  summary: z.string(),
  studioUrl: z.string().url(),
  // Only set for regression_reopened — the specific report whose recurrence
  // reopened the issue (CLAUDE.md §6 / PLAN.md §6.2 "with the new report attached").
  reportId: z.string().uuid().optional()
});

export type IssueNotification = z.infer<typeof IssueNotificationSchema>;
