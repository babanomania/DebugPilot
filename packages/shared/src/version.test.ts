import { describe, expect, it } from "vitest";
import { compareVersions, isVersionAtLeast } from "./version.js";

describe("compareVersions", () => {
  it("treats equal versions as equal", () => {
    expect(compareVersions("1.2.3", "1.2.3")).toBe(0);
  });

  it("compares numeric segments, not lexically (1.10.0 > 1.2.0)", () => {
    expect(compareVersions("1.10.0", "1.2.0")).toBeGreaterThan(0);
  });

  it("compares numeric segments, not lexically (2.4.10 > 2.4.9)", () => {
    // The literal PLAN.md 6.3 example — a plain string compare would put
    // "2.4.10" before "2.4.9" because "1" < "9" lexically.
    expect(compareVersions("2.4.10", "2.4.9")).toBeGreaterThan(0);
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

  it("falls back to string comparison on build-hash suffixes", () => {
    // Build metadata isn't numeric, so it hits the same lenient string
    // fallback as pre-release suffixes — not real semver-spec build-metadata
    // handling (which would ignore it entirely), just documented behavior.
    expect(compareVersions("1.2.0+abc123", "1.2.0+abc123")).toBe(0);
    expect(compareVersions("1.2.0+abc123", "1.2.0+def456")).toBeLessThan(0);
  });

  it("supports a project-level override comparator", () => {
    const alwaysEqual: (a: string, b: string) => number = () => 0;
    expect(compareVersions("9.9.9", "1.0.0", alwaysEqual)).toBe(0);

    const reversed: (a: string, b: string) => number = (a, b) => b.localeCompare(a);
    expect(compareVersions("a", "b", reversed)).toBeGreaterThan(0);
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

  it("threads the override comparator through", () => {
    const alwaysLess: (a: string, b: string) => number = () => -1;
    expect(isVersionAtLeast("9.9.9", "1.0.0", alwaysLess)).toBe(false);
  });
});
