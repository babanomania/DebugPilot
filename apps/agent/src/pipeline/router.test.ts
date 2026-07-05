import { afterEach, describe, expect, it, vi } from "vitest";
import type { IssueNotification } from "@debugpilot/shared";
import { env } from "../env.js";
import { buildSlackPayload, buildStudioIssueUrl, sendSlackNotification } from "./router.js";

const notification: IssueNotification = {
  issueId: "11111111-1111-1111-1111-111111111111",
  projectId: "22222222-2222-2222-2222-222222222222",
  event: "issue_created",
  layer: "backend",
  severity: "high",
  summary: "Submitting a quote fails with a 500 from the policy endpoint.",
  studioUrl: "http://localhost:3000/p/22222222-2222-2222-2222-222222222222/issues/11111111-1111-1111-1111-111111111111"
};

describe("buildSlackPayload", () => {
  it("includes the summary, layer, severity, and studio deep link", () => {
    const payload = buildSlackPayload(notification);
    expect(payload.text).toContain("Submitting a quote fails");
    const flatText = JSON.stringify(payload);
    expect(flatText).toContain("backend");
    expect(flatText).toContain("high");
    expect(flatText).toContain(notification.studioUrl);
  });

  it("labels a regression differently from a new issue", () => {
    const regression = buildSlackPayload({ ...notification, event: "regression_reopened" });
    const created = buildSlackPayload({ ...notification, event: "issue_created" });
    expect(regression.text).toContain("Regression reopened");
    expect(created.text).toContain("New issue");
  });

  it("labels a verified-fixed event distinctly", () => {
    const verified = buildSlackPayload({ ...notification, event: "verified_fixed" });
    expect(verified.text).toContain("Verified fixed");
  });

  it("attaches the new report id for a regression, but not for other events", () => {
    const withReport = buildSlackPayload({
      ...notification,
      event: "regression_reopened",
      reportId: "33333333-3333-3333-3333-333333333333"
    });
    expect(JSON.stringify(withReport)).toContain("33333333-3333-3333-3333-333333333333");

    const withoutReport = buildSlackPayload({ ...notification, event: "issue_created" });
    expect(JSON.stringify(withoutReport)).not.toContain("New report");
  });
});

describe("sendSlackNotification", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("is a no-op when no webhook URL is configured", async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;
    await sendSlackNotification(notification, undefined);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("posts the Slack payload to the configured webhook URL", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchSpy as unknown as typeof fetch;

    await sendSlackNotification(notification, "https://hooks.slack.test/x");

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://hooks.slack.test/x",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("throws when the webhook responds with a non-2xx status", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    global.fetch = fetchSpy as unknown as typeof fetch;

    await expect(
      sendSlackNotification(notification, "https://hooks.slack.test/x")
    ).rejects.toThrow("500");
  });
});

describe("buildStudioIssueUrl", () => {
  it("builds a deep link under the studio base URL, scoped by project", () => {
    expect(buildStudioIssueUrl("proj-1", "abc-123")).toBe(
      `${env.studioBaseUrl}/p/proj-1/issues/abc-123`
    );
  });
});
