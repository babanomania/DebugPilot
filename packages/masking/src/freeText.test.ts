import { describe, expect, it } from "vitest";
import { scanAndMaskFreeText } from "./freeText.js";
import { cardDetector } from "./patterns/card.js";
import { emailDetector } from "./patterns/email.js";

describe("scanAndMaskFreeText", () => {
  it("masks an embedded card number while leaving surrounding text intact", () => {
    const text = 'submit failed for card 4111111111111111 at checkout';
    const result = scanAndMaskFreeText(text, [cardDetector]);
    expect(result).toBe("submit failed for card ●●●●●●●●●●●● at checkout");
  });

  it("masks multiple distinct matches from different detectors", () => {
    const text = "email jane@example.com, card 4111111111111111";
    const result = scanAndMaskFreeText(text, [cardDetector, emailDetector]);
    expect(result).not.toContain("jane@example.com");
    expect(result).not.toContain("4111111111111111");
    expect(result).toContain("email ");
    expect(result).toContain("card ");
  });

  it("returns text unchanged when nothing matches", () => {
    const text = "order id 123456789012 has no secrets";
    expect(scanAndMaskFreeText(text, [cardDetector, emailDetector])).toBe(text);
  });

  it("does not double-mask or corrupt text when the same span is found by two detectors", () => {
    const text = "4111111111111111";
    const result = scanAndMaskFreeText(text, [cardDetector, cardDetector]);
    expect(result).toBe("●●●●●●●●●●●●");
  });
});
