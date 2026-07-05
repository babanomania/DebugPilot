import { expect, test } from "@playwright/test";

/**
 * CLAUDE.md §10 security review trigger: "sends data pre-consent". Consent is
 * the gate (CLAUDE.md §1) — nothing containing session content (breadcrumbs,
 * network, console, replay) may leave the browser before the user explicitly
 * accepts the prompt. The only pre-consent network traffic allowed by design
 * is the heartbeat ping (PLAN.md §6.1), which is deliberately content-free
 * (just a project key + appVersion) — this test asserts that's still true.
 */
test("no session-content request (only the content-free heartbeat) leaves the browser before consent is accepted", async ({
  page
}) => {
  const preConsentRequestBodies: string[] = [];
  let reportsRequestSeenBeforeAccept = false;

  page.on("request", (request) => {
    const url = request.url();
    if (url.endsWith("/v1/reports") && request.method() === "POST") {
      reportsRequestSeenBeforeAccept = true;
    }
    if (url.endsWith("/v1/heartbeat") && request.method() === "POST") {
      preConsentRequestBodies.push(request.postData() ?? "");
    }
  });

  await page.goto("/?bug=500");
  await page.locator('section[data-step="quote"] button').click();
  await page.locator('section[data-step="details"] button:last-of-type').click();
  await page.locator('section[data-step="payment"] button:last-of-type').click();

  await expect(page.locator('[data-testid="dp-consent-prompt"]')).toBeVisible();

  // Consent hasn't been accepted yet — no report upload should have fired.
  expect(reportsRequestSeenBeforeAccept).toBe(false);

  // The only pre-consent traffic (heartbeat) must never carry breadcrumbs,
  // network entries, console logs, or replay events — only the two
  // content-free fields the wire schema allows.
  for (const body of preConsentRequestBodies) {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(["appVersion"]);
  }

  const reportRequestPromise = page.waitForRequest(
    (req) => req.url().endsWith("/v1/reports") && req.method() === "POST"
  );
  await page.locator('[data-testid="dp-consent-accept"]').click();

  const reportRequest = await reportRequestPromise;
  expect(reportRequest.postDataJSON()).toHaveProperty("breadcrumbs");
});
