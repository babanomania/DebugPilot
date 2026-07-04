import { describe, expect, it } from "vitest";
import type { Breadcrumb, ErrorTrigger } from "@debugpilot/shared";
import { computeSignature } from "./signature.js";

function crumb(label: string, timestamp: number): Breadcrumb {
  return {
    id: crypto.randomUUID(),
    timestamp,
    label,
    kind: "click"
  };
}

const breadcrumbs: Breadcrumb[] = [
  crumb("Navigated to /quote", 1),
  crumb('Clicked "Continue"', 2),
  crumb('Clicked "Submit quote"', 3)
];

describe("computeSignature", () => {
  it("is a sha256 hex digest", () => {
    const trigger: ErrorTrigger = {
      kind: "http",
      timestamp: 10,
      networkEntryId: crypto.randomUUID(),
      status: 500,
      normalizedEndpoint: "/policy/:id"
    };
    const sig = computeSignature({ trigger, breadcrumbs });
    expect(sig).toMatch(/^[a-f0-9]{64}$/);
  });

  it("is identical for two reports with the same endpoint/status/breadcrumb tail", () => {
    const triggerA: ErrorTrigger = {
      kind: "http",
      timestamp: 10,
      networkEntryId: crypto.randomUUID(),
      status: 500,
      normalizedEndpoint: "/policy/:id"
    };
    const triggerB: ErrorTrigger = {
      kind: "http",
      timestamp: 9999, // timestamps differ across reports — must not affect signature
      networkEntryId: crypto.randomUUID(),
      status: 500,
      normalizedEndpoint: "/policy/:id"
    };
    expect(computeSignature({ trigger: triggerA, breadcrumbs })).toBe(
      computeSignature({ trigger: triggerB, breadcrumbs })
    );
  });

  it("differs when the http status differs", () => {
    const base = {
      kind: "http" as const,
      timestamp: 10,
      networkEntryId: crypto.randomUUID(),
      normalizedEndpoint: "/policy/:id"
    };
    const sigA = computeSignature({ trigger: { ...base, status: 500 }, breadcrumbs });
    const sigB = computeSignature({ trigger: { ...base, status: 503 }, breadcrumbs });
    expect(sigA).not.toBe(sigB);
  });

  it("differs when the normalized endpoint differs", () => {
    const base = {
      kind: "http" as const,
      timestamp: 10,
      networkEntryId: crypto.randomUUID(),
      status: 500
    };
    const sigA = computeSignature({
      trigger: { ...base, normalizedEndpoint: "/policy/:id" },
      breadcrumbs
    });
    const sigB = computeSignature({
      trigger: { ...base, normalizedEndpoint: "/claims/:id" },
      breadcrumbs
    });
    expect(sigA).not.toBe(sigB);
  });

  it("differs when the breadcrumb tail differs", () => {
    const trigger: ErrorTrigger = {
      kind: "http",
      timestamp: 10,
      networkEntryId: crypto.randomUUID(),
      status: 500,
      normalizedEndpoint: "/policy/:id"
    };
    const otherBreadcrumbs: Breadcrumb[] = [
      crumb("Navigated to /quote", 1),
      crumb('Clicked "Continue"', 2),
      crumb('Clicked "Cancel"', 3)
    ];
    expect(computeSignature({ trigger, breadcrumbs })).not.toBe(
      computeSignature({ trigger, breadcrumbs: otherBreadcrumbs })
    );
  });

  it("uses the first stack frame outside node_modules for exception triggers", () => {
    const stackWithVendorFrameFirst = [
      "TypeError: x is not a function",
      "    at Object.<anonymous> (/app/node_modules/some-lib/index.js:5:10)",
      "    at PolicyForm.handleSubmit (/app/src/PolicyForm.tsx:42:8)"
    ].join("\n");
    const stackWithDifferentAppFrame = [
      "TypeError: x is not a function",
      "    at Object.<anonymous> (/app/node_modules/some-lib/index.js:5:10)",
      "    at ClaimsForm.handleSubmit (/app/src/ClaimsForm.tsx:12:8)"
    ].join("\n");

    const triggerA: ErrorTrigger = {
      kind: "exception",
      timestamp: 10,
      errorName: "TypeError",
      message: "x is not a function",
      stack: stackWithVendorFrameFirst
    };
    const triggerB: ErrorTrigger = {
      kind: "exception",
      timestamp: 10,
      errorName: "TypeError",
      message: "x is not a function",
      stack: stackWithDifferentAppFrame
    };

    expect(computeSignature({ trigger: triggerA, breadcrumbs })).not.toBe(
      computeSignature({ trigger: triggerB, breadcrumbs })
    );
  });

  it("ignores the error message text for exception triggers (name + top app frame only)", () => {
    const stack = [
      "TypeError: original message",
      "    at PolicyForm.handleSubmit (/app/src/PolicyForm.tsx:42:8)"
    ].join("\n");
    const triggerA: ErrorTrigger = {
      kind: "exception",
      timestamp: 10,
      errorName: "TypeError",
      message: "original message",
      stack
    };
    const triggerB: ErrorTrigger = {
      kind: "exception",
      timestamp: 20,
      errorName: "TypeError",
      message: "a completely different message string",
      stack
    };
    expect(computeSignature({ trigger: triggerA, breadcrumbs })).toBe(
      computeSignature({ trigger: triggerB, breadcrumbs })
    );
  });

  it("treats all manual triggers with the same breadcrumb tail as one signature regardless of note", () => {
    const triggerA: ErrorTrigger = { kind: "manual", timestamp: 10, note: "looks broken" };
    const triggerB: ErrorTrigger = { kind: "manual", timestamp: 20, note: "totally different note" };
    expect(computeSignature({ trigger: triggerA, breadcrumbs })).toBe(
      computeSignature({ trigger: triggerB, breadcrumbs })
    );
  });
});
