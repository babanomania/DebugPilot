import { describe, expect, it } from "vitest";
import { ReportSchema } from "./report.js";

function validReport() {
  return {
    reportId: "8f14e45f-ceea-467e-9a3c-fc3f4b7f1d1a",
    projectKey: "dp_live_test",
    sdkVersion: "0.0.0",
    createdAt: new Date().toISOString(),
    consent: { mode: "prompt" as const, grantedAt: new Date().toISOString() },
    trigger: {
      kind: "http" as const,
      timestamp: 1000,
      networkEntryId: "8f14e45f-ceea-467e-9a3c-fc3f4b7f1d1b",
      status: 500,
      normalizedEndpoint: "/policy/:id"
    },
    environment: {
      ua: "test-agent",
      viewport: { width: 1280, height: 800 },
      locale: "en-US",
      timezone: "UTC"
    },
    breadcrumbs: [],
    network: [],
    console: [],
    replayBlobRef: null
  };
}

describe("ReportSchema", () => {
  it("accepts a well-formed report", () => {
    const result = ReportSchema.safeParse(validReport());
    expect(result.success).toBe(true);
  });

  it("rejects a report with a non-discriminated trigger kind", () => {
    const report = validReport();
    // @ts-expect-error intentional invalid kind
    report.trigger.kind = "bogus";
    const result = ReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects a report missing consent", () => {
    const report = validReport() as Record<string, unknown>;
    delete report.consent;
    const result = ReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });
});
