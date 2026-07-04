import { describe, expect, it } from "vitest";
import { computeBlastRadius, type ReportMetaForBlastRadius } from "./blastRadius.js";

const now = new Date("2026-07-04T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

describe("computeBlastRadius", () => {
  it("counts distinct users, ignoring anonymous (null) reports", () => {
    const meta: ReportMetaForBlastRadius[] = [
      { userId: "u1", createdAt: hoursAgo(1) },
      { userId: "u1", createdAt: hoursAgo(2) },
      { userId: "u2", createdAt: hoursAgo(3) },
      { userId: null, createdAt: hoursAgo(4) }
    ];
    const result = computeBlastRadius(meta, undefined, [], now);
    expect(result.distinctUserCount).toBe(2);
    expect(result.totalReportCount).toBe(4);
  });

  it("splits into last-24h vs previous-24h windows", () => {
    const meta: ReportMetaForBlastRadius[] = [
      { userId: "u1", createdAt: hoursAgo(1) }, // last 24h
      { userId: "u2", createdAt: hoursAgo(23) }, // last 24h
      { userId: "u3", createdAt: hoursAgo(30) }, // previous 24h
      { userId: "u4", createdAt: hoursAgo(90) } // older than both windows
    ];
    const result = computeBlastRadius(meta, undefined, [], now);
    expect(result.last24hCount).toBe(2);
    expect(result.previous24hCount).toBe(1);
    expect(result.growthRatio).toBe(2);
  });

  it("treats zero-to-nonzero growth as Infinity, not a divide-by-zero NaN", () => {
    const meta: ReportMetaForBlastRadius[] = [{ userId: "u1", createdAt: hoursAgo(1) }];
    const result = computeBlastRadius(meta, undefined, [], now);
    expect(result.previous24hCount).toBe(0);
    expect(result.growthRatio).toBe(Number.POSITIVE_INFINITY);
  });

  it("reports zero growth when both windows are empty", () => {
    const result = computeBlastRadius([], undefined, [], now);
    expect(result.growthRatio).toBe(0);
  });

  it("flags a conversion-critical route only on an exact normalizedEndpoint match", () => {
    const critical = ["/policy/:id", "/payment/submit"];
    expect(computeBlastRadius([], "/policy/:id", critical, now).isConversionCriticalRoute).toBe(
      true
    );
    expect(computeBlastRadius([], "/quote", critical, now).isConversionCriticalRoute).toBe(false);
    expect(computeBlastRadius([], undefined, critical, now).isConversionCriticalRoute).toBe(false);
  });
});
