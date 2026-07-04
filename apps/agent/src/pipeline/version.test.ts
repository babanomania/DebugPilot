import { describe, expect, it } from "vitest";
import { compareVersions, isVersionAtLeast } from "./version.js";

describe("compareVersions", () => {
  it("treats equal versions as equal", () => {
    expect(compareVersions("1.2.3", "1.2.3")).toBe(0);
  });

  it("compares numeric segments, not lexically (1.10.0 > 1.2.0)", () => {
    expect(compareVersions("1.10.0", "1.2.0")).toBeGreaterThan(0);
  });

  it("compares major before minor", () => {
    expect(compareVersions("2.0.0", "1.9.9")).toBeGreaterThan(0);
  });

  it("treats a shorter version as having implicit trailing zeros", () => {
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("1.2.1", "1.2")).toBeGreaterThan(0);
  });

  it("falls back to string comparison on non-numeric segments", () => {
    expect(compareVersions("1.2.0-beta", "1.2.0-beta")).toBe(0);
    expect(compareVersions("1.2.0-alpha", "1.2.0-beta")).toBeLessThan(0);
  });
});

describe("isVersionAtLeast", () => {
  it("is true when version equals the floor", () => {
    expect(isVersionAtLeast("1.2.3", "1.2.3")).toBe(true);
  });

  it("is false when version is below the floor", () => {
    expect(isVersionAtLeast("1.2.2", "1.2.3")).toBe(false);
  });

  it("is true when version exceeds the floor", () => {
    expect(isVersionAtLeast("1.3.0", "1.2.3")).toBe(true);
  });
});
