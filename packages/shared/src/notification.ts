import { z } from "zod";

/**
 * Generic shape the Router node (apps/agent) hands to each webhook sender.
 * v1 only ships a Slack sender, but this shape is provider-agnostic so a
 * Linear/Jira sender can consume the same payload later (CLAUDE.md §7).
 */
export const IssueNotificationSchema = z.object({
  issueId: z.string().uuid(),
  projectId: z.string().uuid(),
  event: z.enum(["issue_created", "regression_reopened"]),
  layer: z.string(),
  severity: z.string(),
  summary: z.string(),
  studioUrl: z.string().url()
});

export type IssueNotification = z.infer<typeof IssueNotificationSchema>;
