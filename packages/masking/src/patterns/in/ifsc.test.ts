import { describe, expect, it } from "vitest";
import { ifscDetector } from "./ifsc.js";

describe("ifscDetector", () => {
  it("matches a well-formed IFSC code", () => {
    expect(ifscDetector.test("HDFC0001234")).toBe(true);
  });

  it("matches a lowercase-typed IFSC (case-insensitive)", () => {
    expect(ifscDetector.test("hdfc0001234")).toBe(true);
  });

  it("does not match when the 5th character isn't the reserved 0 (negative case)", () => {
    expect(ifscDetector.test("HDFC1001234")).toBe(false);
  });

  it("does not match a too-short code (negative case)", () => {
    expect(ifscDetector.test("HDFC0001")).toBe(false);
  });

  it("scans free text and finds an embedded IFSC code", () => {
    const text = "branch IFSC: HDFC0001234 for NEFT transfers";
    const spans = ifscDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe("HDFC0001234");
  });
});
