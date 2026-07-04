import { describe, expect, it } from "vitest";
import type { NetworkEntry } from "@debugpilot/shared";
import { matchNetworkTrigger, triggerSignature } from "./triggers.js";
import { DEFAULT_ERROR_TRIGGERS } from "./types.js";

function entry(overrides: Partial<NetworkEntry>): NetworkEntry {
  return {
    id: "e1",
    timestamp: 1000,
    method: "POST",
    url: "https://api.example.com/policy/123",
    normalizedUrl: "/policy/:id",
    status: null,
    durationMs: 10,
    requestBody: null,
    responseBody: null,
    failed: false,
    ...overrides
  };
}

describe("matchNetworkTrigger", () => {
  it("matches a configured HTTP error status", () => {
    const trigger = matchNetworkTrigger(entry({ status: 500, failed: true }), DEFAULT_ERROR_TRIGGERS);
    expect(trigger).toEqual({
      kind: "http",
      timestamp: 1000,
      networkEntryId: "e1",
      status: 500,
      normalizedEndpoint: "/policy/:id"
    });
  });

  it("does not match a 2xx response", () => {
    expect(matchNetworkTrigger(entry({ status: 200, failed: false }), DEFAULT_ERROR_TRIGGERS)).toBeNull();
  });

  it("does not match a status outside the configured list", () => {
    expect(matchNetworkTrigger(entry({ status: 404, failed: true }), DEFAULT_ERROR_TRIGGERS)).toBeNull();
  });

  it("matches a pure network failure (no HTTP response) using status 0", () => {
    const trigger = matchNetworkTrigger(
      entry({ status: null, failed: true, errorMessage: "aborted" }),
      DEFAULT_ERROR_TRIGGERS
    );
    expect(trigger?.status).toBe(0);
  });

  it("respects networkFailures: false", () => {
    const trigger = matchNetworkTrigger(entry({ status: null, failed: true }), {
      ...DEFAULT_ERROR_TRIGGERS,
      networkFailures: false
    });
    expect(trigger).toBeNull();
  });
});

describe("triggerSignature", () => {
  it("produces the same signature for two http triggers with the same endpoint+status", () => {
    const a = triggerSignature({
      kind: "http",
      timestamp: 1,
      networkEntryId: "e1",
      status: 500,
      normalizedEndpoint: "/policy/:id"
    });
    const b = triggerSignature({
      kind: "http",
      timestamp: 999,
      networkEntryId: "e2",
      status: 500,
      normalizedEndpoint: "/policy/:id"
    });
    expect(a).toBe(b);
  });

  it("produces different signatures for different endpoints (negative case)", () => {
    const a = triggerSignature({
      kind: "http",
      timestamp: 1,
      networkEntryId: "e1",
      status: 500,
      normalizedEndpoint: "/policy/:id"
    });
    const b = triggerSignature({
      kind: "http",
      timestamp: 1,
      networkEntryId: "e1",
      status: 500,
      normalizedEndpoint: "/claims/:id"
    });
    expect(a).not.toBe(b);
  });

  it("produces the same signature for two exception triggers with the same name+message", () => {
    const a = triggerSignature({
      kind: "exception",
      timestamp: 1,
      errorName: "TypeError",
      message: "Cannot read properties of undefined"
    });
    const b = triggerSignature({
      kind: "exception",
      timestamp: 2,
      errorName: "TypeError",
      message: "Cannot read properties of undefined"
    });
    expect(a).toBe(b);
  });
});
