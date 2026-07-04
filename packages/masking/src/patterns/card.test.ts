import { describe, expect, it } from "vitest";
import { cardDetector } from "./card.js";

describe("cardDetector", () => {
  it("matches a Luhn-valid 16-digit card number", () => {
    expect(cardDetector.test("4111111111111111")).toBe(true);
  });

  it("matches a Luhn-valid card with space separators", () => {
    expect(cardDetector.test("4111 1111 1111 1111")).toBe(true);
  });

  it("does not match a Luhn-invalid 16-digit sequence", () => {
    expect(cardDetector.test("4111111111111112")).toBe(false);
  });

  it("does not match a non-Luhn 12-digit order id (negative case)", () => {
    // 12 digits is also below the 13-digit minimum, so this must never match.
    expect(cardDetector.test("123456789012")).toBe(false);
  });

  it("scans free text and finds an embedded card number without matching the surrounding text", () => {
    const text = 'order confirmed for card 4111111111111111 at checkout';
    const spans = cardDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe("4111111111111111");
  });

  it("does not flag a 12-digit non-Luhn order number embedded in text (negative case)", () => {
    const text = "your order number is 123456789012, thanks!";
    expect(cardDetector.scan(text)).toHaveLength(0);
  });
});
