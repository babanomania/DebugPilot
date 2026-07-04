import { describe, expect, it } from "vitest";
import { isLuhnValid } from "./luhn.js";

describe("Luhn checksum", () => {
  it("validates well-known test card numbers", () => {
    expect(isLuhnValid("4111111111111111")).toBe(true); // Visa test PAN
    expect(isLuhnValid("5500005555555559")).toBe(true); // Mastercard test PAN
    expect(isLuhnValid("340000000000009")).toBe(true); // Amex test PAN
  });

  it("rejects a card number with one digit changed", () => {
    expect(isLuhnValid("4111111111111112")).toBe(false);
  });

  it("rejects non-numeric input", () => {
    expect(isLuhnValid("411111111111111a")).toBe(false);
  });

  it("rejects an arbitrary non-Luhn numeric id", () => {
    expect(isLuhnValid("123456789012")).toBe(false);
  });
});
