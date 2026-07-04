import { describe, expect, it } from "vitest";
import type { Breadcrumb, ErrorTrigger, NetworkEntry } from "@debugpilot/shared";
import { generatePlaywrightSkeleton } from "./index.js";

function breadcrumb(overrides: Partial<Breadcrumb>): Breadcrumb {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    timestamp: 1000,
    label: "Clicked \"Submit\"",
    kind: "click",
    ...overrides
  };
}

describe("generatePlaywrightSkeleton", () => {
  it("turns a click breadcrumb into a role/text locator click", () => {
    const trigger: ErrorTrigger = {
      kind: "http",
      timestamp: 2000,
      networkEntryId: "22222222-2222-2222-2222-222222222222",
      status: 500,
      normalizedEndpoint: "/policy/:id"
    };
    const network: NetworkEntry[] = [
      {
        id: "22222222-2222-2222-2222-222222222222",
        timestamp: 2000,
        method: "POST",
        url: "https://api.example.com/policy/123",
        normalizedUrl: "/policy/:id",
        status: 500,
        durationMs: 120,
        requestBody: null,
        responseBody: null,
        failed: false
      }
    ];

    const script = generatePlaywrightSkeleton({
      breadcrumbs: [breadcrumb({ label: 'Clicked "Submit quote"' })],
      network,
      trigger
    });

    expect(script).toContain(
      "await page.getByRole('button', { name: 'Submit quote' }).or(page.getByText('Submit quote', { exact: true })).click();"
    );
    expect(script).toContain("res.url().includes('/policy/:id')");
    expect(script).toContain("res.status() === 500");
    expect(script).toContain("expect(response.status()).toBe(500);");
  });

  it("turns a route_change breadcrumb into a waitForURL step", () => {
    const trigger: ErrorTrigger = {
      kind: "manual",
      timestamp: 1500
    };
    const script = generatePlaywrightSkeleton({
      breadcrumbs: [breadcrumb({ label: "Navigated to /details", kind: "route_change" })],
      network: [],
      trigger
    });
    expect(script).toContain("await page.waitForURL('**/details');");
  });

  it("comments out form submits instead of inventing a selector", () => {
    const trigger: ErrorTrigger = { kind: "manual", timestamp: 1500 };
    const script = generatePlaywrightSkeleton({
      breadcrumbs: [breadcrumb({ label: 'Submitted form "quote"', kind: "form_submit" })],
      network: [],
      trigger
    });
    expect(script).toContain('// Submitted form "quote"');
    expect(script).not.toContain("page.locator");
  });

  it("adds a pageerror listener and assertion for exception triggers", () => {
    const trigger: ErrorTrigger = {
      kind: "exception",
      timestamp: 3000,
      errorName: "TypeError",
      message: "Cannot read properties of undefined"
    };
    const script = generatePlaywrightSkeleton({ breadcrumbs: [], network: [], trigger });
    expect(script).toContain("page.on('pageerror'");
    expect(script).toContain(
      "expect(pageErrors.some((err) => err.message.includes('Cannot read properties of undefined'))).toBeTruthy();"
    );
  });

  it("never invents a step from data it wasn't given (manual note only)", () => {
    const trigger: ErrorTrigger = { kind: "manual", timestamp: 1500, note: "form looked broken" };
    const script = generatePlaywrightSkeleton({ breadcrumbs: [], network: [], trigger });
    expect(script).toContain("Manual report — no automatic failing assertion");
    expect(script.match(/await page\./g)?.length ?? 0).toBe(1); // only the initial goto
  });

  it("preserves manual breadcrumb data as a comment without executing it", () => {
    const trigger: ErrorTrigger = { kind: "manual", timestamp: 1500 };
    const script = generatePlaywrightSkeleton({
      breadcrumbs: [
        breadcrumb({
          label: "Submitted claim",
          kind: "manual",
          data: { policyId: "abc-123" }
        })
      ],
      network: [],
      trigger
    });
    expect(script).toContain('// Submitted claim {"policyId":"abc-123"}');
  });
});
