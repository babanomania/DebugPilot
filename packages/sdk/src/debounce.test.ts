import { describe, expect, it } from "vitest";
import { TriggerDebouncer } from "./debounce.js";

describe("TriggerDebouncer", () => {
  it("fires the first time a signature is seen", () => {
    const debouncer = new TriggerDebouncer(1000, () => 0);
    expect(debouncer.shouldFire("sig-a")).toBe(true);
  });

  it("suppresses a repeat of the same signature within the window", () => {
    let now = 0;
    const debouncer = new TriggerDebouncer(1000, () => now);
    expect(debouncer.shouldFire("sig-a")).toBe(true);
    now = 500;
    expect(debouncer.shouldFire("sig-a")).toBe(false);
  });

  it("fires again once the window has elapsed", () => {
    let now = 0;
    const debouncer = new TriggerDebouncer(1000, () => now);
    expect(debouncer.shouldFire("sig-a")).toBe(true);
    now = 1500;
    expect(debouncer.shouldFire("sig-a")).toBe(true);
  });

  it("does not suppress a different signature (negative case)", () => {
    let now = 0;
    const debouncer = new TriggerDebouncer(1000, () => now);
    expect(debouncer.shouldFire("sig-a")).toBe(true);
    now = 100;
    expect(debouncer.shouldFire("sig-b")).toBe(true);
  });
});
