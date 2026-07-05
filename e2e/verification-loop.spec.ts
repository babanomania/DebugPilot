import { expect, test } from "@playwright/test";

/**
 * Phase 6's backend state machine (fix_pending -> verified_fixed on N clean
 * sessions, or -> reopened on recurrence) is already covered end-to-end
 * against the real DB by apps/agent/src/pipeline/verification.test.ts's
 * "Phase 6 acceptance scenario" — that's a state-machine test, not a browser
 * concern. What's uniquely e2e-testable here is 6.5's demo version switcher:
 * that `?v=` actually changes the appVersion the real SDK sends to the real
 * ingest service, since that's the only new wiring between the browser and
 * the backend this phase introduces.
 */
test("demo's ?v= param controls the appVersion sent in both the heartbeat and report uploads", async ({
  page
}) => {
  const heartbeatRequest = page.waitForRequest(
    (req) => req.url().endsWith("/v1/heartbeat") && req.method() === "POST"
  );

  await page.goto("/?v=1.1.0");

  const heartbeat = await heartbeatRequest;
  expect(heartbeat.postDataJSON()).toMatchObject({ appVersion: "1.1.0" });

  const reportRequest = page.waitForRequest(
    (req) => req.url().endsWith("/v1/reports") && req.method() === "POST"
  );

  await page.goto("/?v=1.1.0&bug=500");
  await page.locator('section[data-step="quote"] button').click();
  await page.locator('section[data-step="details"] button:last-of-type').click();
  await page.locator('section[data-step="payment"] button:last-of-type').click();

  await page.locator('[data-testid="dp-consent-accept"]').click();

  const report = await reportRequest;
  expect(report.postDataJSON()).toMatchObject({ appVersion: "1.1.0" });
});
