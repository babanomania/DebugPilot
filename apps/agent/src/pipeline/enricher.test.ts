import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildEnrichedTimeline, type ReportForEnrichment } from "./enricher.js";

const baseReport: ReportForEnrichment = {
  id: "11111111-1111-1111-1111-111111111111",
  breadcrumbs: [
    { id: crypto.randomUUID(), timestamp: 100, label: "Navigated to /quote", kind: "route_change" },
    { id: crypto.randomUUID(), timestamp: 300, label: 'Clicked "Submit quote"', kind: "click" }
  ],
  network: [
    {
      id: crypto.randomUUID(),
      timestamp: 350,
      method: "POST",
      url: "https://api.example.com/policy/123",
      normalizedUrl: "/policy/:id",
      status: 500,
      durationMs: 80,
      requestBody: null,
      responseBody: null,
      failed: false
    }
  ],
  console: [
    { id: crypto.randomUUID(), timestamp: 340, level: "error", args: ["Request failed"] }
  ],
  trigger: {
    kind: "http",
    timestamp: 400,
    networkEntryId: "22222222-2222-2222-2222-222222222222",
    status: 500,
    normalizedEndpoint: "/policy/:id"
  }
};

describe("buildEnrichedTimeline", () => {
  it("orders entries chronologically and numbers them for citation", async () => {
    const result = await buildEnrichedTimeline(baseReport, {
      fetchBlobUrl: async () => null,
      fetchBlobBytes: async () => {
        throw new Error("should not be called when there's no blob");
      }
    });

    expect(result.timeline.map((t) => t.kind)).toEqual([
      "breadcrumb",
      "breadcrumb",
      "console",
      "network",
      "trigger"
    ]);
    expect(result.timeline.map((t) => t.line)).toEqual([1, 2, 3, 4, 5]);
    expect(result.timeline[0]?.text).toBe("Navigated to /quote");
    expect(result.timeline.at(-1)?.text).toBe("TRIGGER: HTTP 500 on /policy/:id");
  });

  it("computes session stats without a replay blob", async () => {
    const result = await buildEnrichedTimeline(baseReport, {
      fetchBlobUrl: async () => null,
      fetchBlobBytes: async () => {
        throw new Error("should not be called");
      }
    });

    expect(result.stats).toEqual({
      breadcrumbCount: 2,
      networkCount: 1,
      networkFailureCount: 0,
      consoleErrorCount: 1,
      replayEventCount: null,
      durationMs: 300 // trigger.timestamp (400) - first entry timestamp (100)
    });
  });

  it("counts replay events from a gzip blob without exposing the raw events", async () => {
    const fakeEvents = [{ type: 4 }, { type: 2 }, { type: 3 }];
    const compressed = gzipSync(Buffer.from(JSON.stringify(fakeEvents)));

    const result = await buildEnrichedTimeline(baseReport, {
      fetchBlobUrl: async () => "https://minio.local/signed-url",
      fetchBlobBytes: async (url) => {
        expect(url).toBe("https://minio.local/signed-url");
        return compressed.buffer.slice(
          compressed.byteOffset,
          compressed.byteOffset + compressed.byteLength
        );
      }
    });

    expect(result.stats.replayEventCount).toBe(3);
  });

  it("rejects a report whose stored breadcrumbs no longer match the wire schema", async () => {
    const malformed: ReportForEnrichment = {
      ...baseReport,
      breadcrumbs: [{ notAValidBreadcrumb: true }]
    };
    await expect(
      buildEnrichedTimeline(malformed, {
        fetchBlobUrl: async () => null,
        fetchBlobBytes: async () => {
          throw new Error("should not be called");
        }
      })
    ).rejects.toThrow();
  });
});
