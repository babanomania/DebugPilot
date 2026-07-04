import { describe, expect, it } from "vitest";
import { mobileDetector } from "./mobile.js";

describe("mobileDetector", () => {
  it("matches a bare 10-digit Indian mobile number", () => {
    expect(mobileDetector.test("9876543210")).toBe(true);
  });

  it("matches with a +91 prefix", () => {
    expect(mobileDetector.test("+91 9876543210")).toBe(true);
  });

  it("does not match a 10-digit number starting with 0-5 (negative case)", () => {
    expect(mobileDetector.test("1234567890")).toBe(false);
  });

  it("does not match a 9-digit number (negative case)", () => {
    expect(mobileDetector.test("987654321")).toBe(false);
  });

  it("scans free text and finds an embedded mobile number", () => {
    const text = "call us at 9876543210 for support";
    const spans = mobileDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe("9876543210");
  });
});
