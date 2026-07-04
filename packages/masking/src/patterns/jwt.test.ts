import { describe, expect, it } from "vitest";
import { jwtDetector } from "./jwt.js";

const SAMPLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dQw4w9WgXcQ";

describe("jwtDetector", () => {
  it("matches a well-formed JWT", () => {
    expect(jwtDetector.test(SAMPLE_JWT)).toBe(true);
  });

  it("does not match a plain base64-ish string without the eyJ header marker (negative case)", () => {
    expect(jwtDetector.test("dGhpcyBpcyBub3QgYSBqd3Q=")).toBe(false);
  });

  it("does not match text with only two dot-separated segments (negative case)", () => {
    expect(jwtDetector.test("eyJhbGciOiJIUzI1NiJ9.dQw4w9WgXcQ")).toBe(false);
  });

  it("scans free text and finds an embedded JWT", () => {
    const text = `Authorization: Bearer ${SAMPLE_JWT}`;
    const spans = jwtDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe(SAMPLE_JWT);
  });
});
