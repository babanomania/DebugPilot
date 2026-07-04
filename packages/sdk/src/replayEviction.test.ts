import { describe, expect, it } from "vitest";
import { evictReplayEvents, FULL_SNAPSHOT_EVENT_TYPE } from "./replayEviction.js";

interface FakeEvent {
  type: number;
  timestamp: number;
  label: string;
}

const META = 4;
const INCREMENTAL = 3;

function snapshot(timestamp: number, label: string): FakeEvent {
  return { type: FULL_SNAPSHOT_EVENT_TYPE, timestamp, label };
}
function meta(timestamp: number, label: string): FakeEvent {
  return { type: META, timestamp, label };
}
function incremental(timestamp: number, label: string): FakeEvent {
  return { type: INCREMENTAL, timestamp, label };
}

const sizeOf = () => 1; // 1 "byte" per event for size-cap tests

describe("evictReplayEvents", () => {
  it("keeps everything when nothing is old enough or over the byte cap", () => {
    const events = [meta(0, "m0"), snapshot(0, "s0"), incremental(10, "i0")];
    const result = evictReplayEvents(events, { maxAgeMs: 1000, maxBytes: 100, now: 20, sizeOf });
    expect(result.events).toEqual(events);
    expect(result.needsFreshSnapshot).toBe(false);
  });

  it("trims age-based eviction back to the latest full-snapshot boundary at or before the cutoff", () => {
    const events = [
      meta(0, "m0"),
      snapshot(0, "s0"),
      incremental(50, "i0"),
      meta(100, "m1"),
      snapshot(100, "s1"),
      incremental(150, "i1")
    ];
    // cutoff = now(200) - maxAgeMs(90) = 110 -> the s1 boundary (ts=100) is the latest
    // snapshot at or before the cutoff, so we trim back to it, not into the middle of i1.
    const result = evictReplayEvents(events, { maxAgeMs: 90, maxBytes: 1000, now: 200, sizeOf });
    expect(result.events.map((e) => e.label)).toEqual(["s1", "i1"]);
    expect(result.needsFreshSnapshot).toBe(false);
  });

  it("never cuts mid-incremental-stream: skips age eviction if no snapshot is old enough", () => {
    const events = [meta(50, "m0"), snapshot(50, "s0"), incremental(90, "i0")];
    // cutoff = 100 - 200 = -100; the only snapshot (ts=50) is newer than the cutoff,
    // so there's no safe boundary to trim to -> eviction is skipped entirely this pass.
    const result = evictReplayEvents(events, { maxAgeMs: 200, maxBytes: 1000, now: 100, sizeOf });
    expect(result.events).toEqual(events);
    expect(result.needsFreshSnapshot).toBe(false);
  });

  it("drops whole snapshot segments from the front under the byte cap", () => {
    const events = [
      snapshot(0, "s0"),
      incremental(10, "i0"),
      snapshot(20, "s1"),
      incremental(30, "i1"),
      snapshot(40, "s2"),
      incremental(50, "i2")
    ];
    // 6 events at 1 byte each = 6 bytes; cap of 3 should drop the oldest segment(s).
    const result = evictReplayEvents(events, { maxAgeMs: 1_000_000, maxBytes: 3, now: 60, sizeOf });
    expect(result.events.map((e) => e.label)).toEqual(["s2", "i2"]);
    expect(result.needsFreshSnapshot).toBe(false);
  });

  it("stops size-eviction rather than dropping the only remaining segment", () => {
    const events = [snapshot(0, "s0"), incremental(10, "i0"), incremental(20, "i1")];
    const result = evictReplayEvents(events, { maxAgeMs: 1_000_000, maxBytes: 1, now: 30, sizeOf });
    expect(result.events.map((e) => e.label)).toEqual(["s0", "i0", "i1"]);
  });

  it("flags needsFreshSnapshot when the buffer doesn't start on a snapshot boundary", () => {
    const events = [incremental(0, "i0"), incremental(10, "i1")];
    const result = evictReplayEvents(events, { maxAgeMs: 1_000_000, maxBytes: 1000, now: 20, sizeOf });
    expect(result.needsFreshSnapshot).toBe(true);
  });
});
