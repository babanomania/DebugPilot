import { describe, expect, it } from "vitest";
import { RingBuffer } from "./ringBuffer.js";

interface Entry {
  timestamp: number;
  label: string;
}

describe("RingBuffer", () => {
  it("keeps entries within the age window", () => {
    let now = 0;
    const buffer = new RingBuffer<Entry>({ maxAgeMs: 1000, now: () => now });

    buffer.push({ timestamp: 0, label: "a" });
    now = 500;
    buffer.push({ timestamp: 500, label: "b" });

    expect(buffer.snapshot().map((e) => e.label)).toEqual(["a", "b"]);
  });

  it("evicts entries older than maxAgeMs on push", () => {
    let now = 0;
    const buffer = new RingBuffer<Entry>({ maxAgeMs: 1000, now: () => now });

    buffer.push({ timestamp: 0, label: "a" });
    now = 1500;
    buffer.push({ timestamp: 1500, label: "b" });

    expect(buffer.snapshot().map((e) => e.label)).toEqual(["b"]);
  });

  it("evicts stale entries on snapshot() even without a new push", () => {
    let now = 0;
    const buffer = new RingBuffer<Entry>({ maxAgeMs: 1000, now: () => now });

    buffer.push({ timestamp: 0, label: "a" });
    now = 2000;

    expect(buffer.snapshot()).toEqual([]);
  });

  it("caps total entry count regardless of age", () => {
    let now = 0;
    const buffer = new RingBuffer<Entry>({ maxAgeMs: 1_000_000, maxEntries: 2, now: () => now });

    buffer.push({ timestamp: now++, label: "a" });
    buffer.push({ timestamp: now++, label: "b" });
    buffer.push({ timestamp: now++, label: "c" });

    expect(buffer.snapshot().map((e) => e.label)).toEqual(["b", "c"]);
  });

  it("clear() empties the buffer", () => {
    const buffer = new RingBuffer<Entry>({ maxAgeMs: 1000 });
    buffer.push({ timestamp: Date.now(), label: "a" });
    buffer.clear();
    expect(buffer.snapshot()).toEqual([]);
  });
});
