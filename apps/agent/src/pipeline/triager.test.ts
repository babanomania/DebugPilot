import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BlastRadiusResult } from "./blastRadius.js";
import type { SessionStats, TimelineLine } from "./enricher.js";

const { callStructured } = vi.hoisted(() => ({ callStructured: vi.fn() }));
vi.mock("../llm/client.js", () => ({ callStructured }));

const { triageIssue } = await import("./triager.js");

beforeEach(() => {
  callStructured.mockReset();
});

const timeline: TimelineLine[] = [
  { line: 1, timestamp: 0, kind: "trigger", text: "TRIGGER: HTTP 500 on /policy/:id" }
];
const stats: SessionStats = {
  breadcrumbCount: 0,
  networkCount: 1,
  networkFailureCount: 0,
  consoleErrorCount: 0,
  replayEventCount: null,
  durationMs: 0
};
const blastRadius: BlastRadiusResult = {
  distinctUserCount: 1,
  totalReportCount: 1,
  last24hCount: 1,
  previous24hCount: 0,
  growthRatio: Number.POSITIVE_INFINITY,
  isConversionCriticalRoute: true
};

describe("triageIssue", () => {
  it("returns the LLM's validated classification on success", async () => {
    callStructured.mockResolvedValueOnce({
      layer: "backend",
      severity: "high",
      reasoning: "500 on a conversion-critical route with growing report volume."
    });

    const result = await triageIssue({ timeline, stats, blastRadius });

    expect(result).toEqual({
      layer: "backend",
      severity: "high",
      reasoning: "500 on a conversion-critical route with growing report volume."
    });
  });

  it("falls back to unclassified when the LLM call throws (retry already exhausted in the client)", async () => {
    callStructured.mockRejectedValueOnce(new Error("still invalid after retry"));

    const result = await triageIssue({ timeline, stats, blastRadius });

    expect(result.layer).toBe("unclassified");
    expect(result.severity).toBe("unclassified");
    expect(result.reasoning).toContain("still invalid after retry");
  });
});
