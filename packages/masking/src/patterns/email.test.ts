import { describe, expect, it } from "vitest";
import { emailDetector } from "./email.js";

describe("emailDetector", () => {
  it("matches a well-formed email", () => {
    expect(emailDetector.test("jane.doe@example.com")).toBe(true);
  });

  it("does not match plain text without an @ sign (negative case)", () => {
    expect(emailDetector.test("not an email address")).toBe(false);
  });

  it("does not match a bare username without a domain (negative case)", () => {
    expect(emailDetector.test("jane.doe")).toBe(false);
  });

  it("scans free text and finds an embedded email", () => {
    const text = "please contact jane.doe@example.com for support";
    const spans = emailDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe("jane.doe@example.com");
  });
});
