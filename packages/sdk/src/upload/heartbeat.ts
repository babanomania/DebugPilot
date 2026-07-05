import type { HeartbeatRequest } from "@debugpilot/shared";

export interface SendHeartbeatOptions {
  endpoint: string;
  projectKey: string;
  appVersion?: string;
}

/**
 * Fire-and-forget session ping (CLAUDE.md §6, PLAN.md §6.1) — a traffic
 * denominator for the fix verification loop, not user-facing functionality,
 * so failures are swallowed rather than surfaced. No `appVersion` configured
 * means there's nothing for the verification loop to bucket this session
 * under, so skip sending entirely.
 */
export async function sendHeartbeat(options: SendHeartbeatOptions): Promise<void> {
  if (!options.appVersion) return;

  const body: HeartbeatRequest = { appVersion: options.appVersion };
  try {
    await fetch(`${options.endpoint}/v1/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-dp-project-key": options.projectKey },
      body: JSON.stringify(body)
    });
  } catch {
    // best-effort only
  }
}
