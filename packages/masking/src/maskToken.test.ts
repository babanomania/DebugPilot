import { describe, expect, it } from "vitest";
import { lengthBucketFor, maskToken } from "./maskToken.js";

describe("lengthBucketFor", () => {
  it("buckets short values (<=4 chars)", () => {
    expect(lengthBucketFor(1)).toBe("short");
    expect(lengthBucketFor(4)).toBe("short");
  });

  it("buckets medium values (5-12 chars)", () => {
    expect(lengthBucketFor(5)).toBe("medium");
    expect(lengthBucketFor(12)).toBe("medium");
  });

  it("buckets long values (>12 chars)", () => {
    expect(lengthBucketFor(13)).toBe("long");
    expect(lengthBucketFor(9999)).toBe("long");
  });
});

describe("maskToken", () => {
  it("never reveals the exact original length, only the bucket", () => {
    expect(maskToken(1)).toBe(maskToken(4));
    expect(maskToken(5)).toBe(maskToken(12));
    expect(maskToken(13)).toBe(maskToken(500));
  });

  it("produces distinct fixed-length tokens per bucket", () => {
    expect(maskToken(3)).toBe("●●●●");
    expect(maskToken(8)).toBe("●●●●●●●●");
    expect(maskToken(20)).toBe("●●●●●●●●●●●●");
  });

  it("never includes any character from the original value", () => {
    const token = maskToken(16);
    expect(token).not.toMatch(/[0-9a-zA-Z]/);
  });
});
