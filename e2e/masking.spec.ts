import { expect, test } from "@playwright/test";

const SEEDED_CARD = "4111111111111111";
// Verhoeff-valid Aadhaar: base "23456789012" + check digit "4" (see packages/masking/src/verhoeff.ts).
const SEEDED_AADHAAR = "234567890124";
const SEEDED_CVV = "123";
// 12 digits but fails the Verhoeff checksum — must remain visible (negative case).
const NON_SECRET_REFERENCE_ID = "123456789012";

test("frozen PendingReport never contains seeded secrets, but keeps the non-secret reference id", async ({
  page
}) => {
  await page.goto("/?debug=1&bug=500");

  await page.locator('section[data-step="quote"] button').click();

  await page.locator("#aadhaarNumber").fill(SEEDED_AADHAAR);
  await page.locator('section[data-step="details"] button:last-of-type').click();

  await page.locator('section[data-step="payment"] input[autocomplete="cc-number"]').fill(SEEDED_CARD);
  await page.locator('section[data-step="payment"] input[autocomplete="cc-csc"]').fill(SEEDED_CVV);
  await page.locator('section[data-step="payment"] button:last-of-type').click();

  const pendingReportPre = page.locator('[data-testid="dp-debug-pending-report"]');
  await expect(pendingReportPre).toBeVisible();

  const reportJson = await pendingReportPre.textContent();
  expect(reportJson).toBeTruthy();
  const serialized = reportJson!;

  expect(serialized).not.toContain(SEEDED_CARD);
  expect(serialized).not.toContain(SEEDED_AADHAAR);
  // A bare "123" is too generic to assert absence of (e.g. it's a substring of the
  // reference id and of PendingReport-generated ids), so check the actual masked field.
  const report = JSON.parse(serialized) as { network: Array<{ requestBody: string | null }> };
  const requestBody = report.network[0]?.requestBody;
  expect(requestBody).toBeTruthy();
  expect(requestBody).toContain('"cvv":"●●●●"');
  expect(requestBody).not.toMatch(/"cvv":"123"/);

  expect(serialized).toContain(NON_SECRET_REFERENCE_ID);
});
