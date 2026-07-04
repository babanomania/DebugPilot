import { describe, expect, it } from "vitest";
import {
  isPasswordType,
  isPaymentAutocomplete,
  matchesAttributeHeuristic,
  matchesValueShape,
  shouldMaskField
} from "./fieldRules.js";
import { DEFAULT_MASKING_CONFIG, resolveMaskingConfig } from "./types.js";

describe("isPasswordType", () => {
  it("matches type=password", () => expect(isPasswordType("password")).toBe(true));
  it("does not match type=text (negative case)", () => expect(isPasswordType("text")).toBe(false));
});

describe("isPaymentAutocomplete", () => {
  it("matches cc-number", () => expect(isPaymentAutocomplete("cc-number")).toBe(true));
  it("matches cc-csc", () => expect(isPaymentAutocomplete("cc-csc")).toBe(true));
  it("does not match an unrelated autocomplete value (negative case)", () =>
    expect(isPaymentAutocomplete("given-name")).toBe(false));
  it("does not match when absent (negative case)", () => expect(isPaymentAutocomplete(null)).toBe(false));
});

describe("matchesAttributeHeuristic", () => {
  it("matches an id containing 'cvv'", () => expect(matchesAttributeHeuristic("field-cvv-input")).toBe(true));
  it("matches a label containing 'Aadhaar'", () => expect(matchesAttributeHeuristic("Aadhaar Number")).toBe(true));
  it("does not match an unrelated label (negative case)", () =>
    expect(matchesAttributeHeuristic("Vehicle make")).toBe(false));
});

describe("matchesValueShape", () => {
  it("matches a Luhn-valid card value", () => {
    expect(matchesValueShape("4111111111111111", DEFAULT_MASKING_CONFIG)).toBe(true);
  });
  it("does not match an arbitrary non-shaped string (negative case)", () => {
    expect(matchesValueShape("standard coverage", DEFAULT_MASKING_CONFIG)).toBe(false);
  });
});

describe("shouldMaskField waterfall", () => {
  it("masks password fields even in off mode", () => {
    const config = resolveMaskingConfig({ mode: "off" });
    expect(shouldMaskField({ type: "password" }, config)).toBe(true);
  });

  it("masks payment autocomplete fields even with an allowSelector match", () => {
    const config = resolveMaskingConfig();
    expect(
      shouldMaskField({ autocomplete: "cc-number", matchesAllowSelector: true }, config)
    ).toBe(true);
  });

  it("strict mode masks a plain text field with no other signal", () => {
    const config = resolveMaskingConfig({ mode: "strict" });
    expect(shouldMaskField({ type: "text" }, config)).toBe(true);
  });

  it("allowSelectors overrides maskSelectors (but not unconditional rules)", () => {
    const config = resolveMaskingConfig();
    expect(
      shouldMaskField({ matchesMaskSelector: true, matchesAllowSelector: true }, config)
    ).toBe(false);
  });

  it("maskSelectors forces masking in smart mode", () => {
    const config = resolveMaskingConfig();
    expect(shouldMaskField({ matchesMaskSelector: true }, config)).toBe(true);
  });

  it("off mode ignores attribute heuristics and value shape", () => {
    const config = resolveMaskingConfig({ mode: "off" });
    expect(shouldMaskField({ attributeText: "cvv field", value: "4111111111111111" }, config)).toBe(
      false
    );
  });

  it("smart mode masks via attribute heuristic alone", () => {
    const config = resolveMaskingConfig();
    expect(shouldMaskField({ attributeText: "Card CVV" }, config)).toBe(true);
  });

  it("smart mode masks via value shape alone", () => {
    const config = resolveMaskingConfig();
    expect(shouldMaskField({ value: "4111111111111111" }, config)).toBe(true);
  });

  it("smart mode does not mask an unrelated plain field (negative case)", () => {
    const config = resolveMaskingConfig();
    expect(
      shouldMaskField({ type: "text", attributeText: "Vehicle make", value: "Toyota" }, config)
    ).toBe(false);
  });
});
