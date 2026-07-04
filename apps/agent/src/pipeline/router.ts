import type { IssueNotification } from "@debugpilot/shared";
import { env } from "../env.js";

interface SlackBlock {
  type: string;
  text?: { type: string; text: string };
  fields?: Array<{ type: string; text: string }>;
}

interface SlackWebhookPayload {
  text: string;
  blocks: SlackBlock[];
}

export function buildSlackPayload(notification: IssueNotification): SlackWebhookPayload {
  const title =
    notification.event === "regression_reopened"
      ? ":red_circle: Regression reopened"
      : ":bug: New issue";

  return {
    text: `${title}: ${notification.summary}`,
    blocks: [
      {
        type: "section",
        text: { type: "mrkdwn", text: `*${title}*\n${notification.summary}` }
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Layer:*\n${notification.layer}` },
          { type: "mrkdwn", text: `*Severity:*\n${notification.severity}` },
          { type: "mrkdwn", text: `*Studio:*\n<${notification.studioUrl}|Open issue>` }
        ]
      }
    ]
  };
}

/**
 * v1 ships Slack only (CLAUDE.md §7). No webhook URL configured is a no-op,
 * not an error — most local/dev projects won't have one set.
 */
export async function sendSlackNotification(
  notification: IssueNotification,
  webhookUrl: string | undefined = env.slackWebhookUrl
): Promise<void> {
  if (!webhookUrl) return;

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(buildSlackPayload(notification))
  });

  if (!response.ok) {
    throw new Error(`Slack webhook failed with status ${response.status}`);
  }
}

export function buildStudioIssueUrl(issueId: string): string {
  return `${env.studioBaseUrl}/issues/${issueId}`;
}
