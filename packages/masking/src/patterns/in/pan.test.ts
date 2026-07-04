import { describe, expect, it } from "vitest";
import { panDetector } from "./pan.js";

describe("panDetector", () => {
  it("matches a well-formed PAN", () => {
    expect(panDetector.test("ABCPD1234E")).toBe(true);
  });

  it("matches a lowercase-typed PAN (case-insensitive)", () => {
    expect(panDetector.test("abcpd1234e")).toBe(true);
  });

  it("does not match a string with the wrong letter/digit layout (negative case)", () => {
    expect(panDetector.test("ABCD12345E")).toBe(false); // 4 letters, not 5
  });

  it("does not match a plain 10-character alphanumeric id with digits in the wrong place (negative case)", () => {
    expect(panDetector.test("ABCDEFGH12")).toBe(false);
  });

  it("scans free text and finds an embedded PAN", () => {
    const text = "PAN on file: ABCPD1234E for verification";
    const spans = panDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe("ABCPD1234E");
  });
});
