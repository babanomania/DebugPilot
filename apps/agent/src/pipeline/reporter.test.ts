import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TimelineLine } from "./enricher.js";

const { callStructured } = vi.hoisted(() => ({ callStructured: vi.fn() }));
vi.mock("../llm/client.js", () => ({ callStructured }));

const { reportIssue } = await import("./reporter.js");

beforeEach(() => {
  callStructured.mockReset();
});

const timeline: TimelineLine[] = [
  { line: 1, timestamp: 100, kind: "breadcrumb", text: "Navigated to /quote" },
  { line: 2, timestamp: 200, kind: "breadcrumb", text: 'Clicked "Submit quote"' },
  { line: 3, timestamp: 250, kind: "console", text: "console.error: validation warning" },
  { line: 4, timestamp: 300, kind: "network", text: "POST /policy/:id -> 500 (80ms)" },
  { line: 5, timestamp: 300, kind: "trigger", text: "TRIGGER: HTTP 500 on /policy/:id" }
];

describe("reportIssue", () => {
  it("returns the LLM result when every step cites a real breadcrumb/network/trigger line", async () => {
    callStructured.mockResolvedValueOnce({
      summary: "Submitting a quote fails with a 500 from the policy endpoint.",
      steps: [
        { step: 1, description: "Navigate to the quote page.", timelineLine: 1 },
        { step: 2, description: "Click Submit quote.", timelineLine: 2 },
        { step: 3, description: "The policy request returns 500.", timelineLine: 5 }
      ]
    });

    const result = await reportIssue({ timeline });

    expect(callStructured).toHaveBeenCalledTimes(1);
    expect(result.steps).toHaveLength(3);
    expect(result.summary).toContain("500");
  });

  it("rejects a step that cites a console line and retries with the validation error", async () => {
    callStructured
      .mockResolvedValueOnce({
        summary: "bad first attempt",
        steps: [{ step: 1, description: "Saw a validation warning.", timelineLine: 3 }]
      })
      .mockResolvedValueOnce({
        summary: "Submitting a quote fails with a 500 from the policy endpoint.",
        steps: [{ step: 1, description: "Click Submit quote.", timelineLine: 2 }]
      });

    const result = await reportIssue({ timeline });

    expect(callStructured).toHaveBeenCalledTimes(2);
    const secondCallArgs = callStructured.mock.calls[1]![0];
    expect(secondCallArgs.user).toContain("cite a timeline line that isn't a real");
    expect(result.steps[0]?.timelineLine).toBe(2);
  });

  it("rejects a step citing a line number past the end of the timeline", async () => {
    callStructured
      .mockResolvedValueOnce({
        summary: "bad",
        steps: [{ step: 1, description: "made up step", timelineLine: 999 }]
      })
      .mockResolvedValueOnce({
        summary: "good",
        steps: [{ step: 1, description: "Click Submit quote.", timelineLine: 2 }]
      });

    const result = await reportIssue({ timeline });
    expect(result.steps[0]?.timelineLine).toBe(2);
  });

  it("falls back to a deterministic, LLM-free report when both attempts are invalid", async () => {
    callStructured
      .mockResolvedValueOnce({
        summary: "bad",
        steps: [{ step: 1, description: "invented", timelineLine: 3 }]
      })
      .mockResolvedValueOnce({
        summary: "still bad",
        steps: [{ step: 1, description: "still invented", timelineLine: 3 }]
      });

    const result = await reportIssue({ timeline });

    expect(callStructured).toHaveBeenCalledTimes(2);
    expect(result.summary).toContain("Automatic prose summary was unavailable");
    // Deterministic fallback uses only breadcrumb/network/trigger lines (1,2,4,5), never the console line (3).
    expect(result.steps.map((s) => s.timelineLine)).toEqual([1, 2, 4, 5]);
  });

  it("falls back deterministically when the LLM call itself throws", async () => {
    callStructured.mockRejectedValueOnce(new Error("network error"));
    callStructured.mockRejectedValueOnce(new Error("network error again"));

    const result = await reportIssue({ timeline });
    expect(result.steps.map((s) => s.timelineLine)).toEqual([1, 2, 4, 5]);
  });
});
