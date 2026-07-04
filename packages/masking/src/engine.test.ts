import { describe, expect, it } from "vitest";
import { maskFieldValue, maskFreeText, maskJsonText, maskStructuredValue } from "./engine.js";
import { resolveMaskingConfig } from "./types.js";
import { computeVerhoeffCheckDigit } from "./verhoeff.js";

function validAadhaar(base11: string): string {
  return `${base11}${computeVerhoeffCheckDigit(base11)}`;
}

describe("maskFieldValue", () => {
  it("masks a password field's value", () => {
    const config = resolveMaskingConfig();
    expect(maskFieldValue("hunter2", { type: "password" }, config)).toBe("●●●●●●●●");
  });

  it("leaves an unrelated field's value untouched (negative case)", () => {
    const config = resolveMaskingConfig();
    expect(maskFieldValue("Toyota", { type: "text", attributeText: "Vehicle make" }, config)).toBe(
      "Toyota"
    );
  });
});

describe("maskFreeText", () => {
  it("off mode passes text through unchanged", () => {
    const config = resolveMaskingConfig({ mode: "off" });
    const text = "card 4111111111111111 on file";
    expect(maskFreeText(text, config)).toBe(text);
  });

  it("strict mode masks the entire blob", () => {
    const config = resolveMaskingConfig({ mode: "strict" });
    const text = "hello world";
    const result = maskFreeText(text, config);
    expect(result).not.toContain("hello");
    expect(result).not.toContain("world");
  });

  it("smart mode masks only the embedded sensitive span", () => {
    const config = resolveMaskingConfig();
    const text = "card 4111111111111111 on file";
    const result = maskFreeText(text, config);
    expect(result).toContain("card ");
    expect(result).toContain(" on file");
    expect(result).not.toContain("4111111111111111");
  });

  it("smart mode with patterns: in also masks an embedded valid Aadhaar", () => {
    const config = resolveMaskingConfig({ patterns: "in" });
    const aadhaar = validAadhaar("23456789012");
    const text = `profile aadhaar ${aadhaar} saved`;
    const result = maskFreeText(text, config);
    expect(result).not.toContain(aadhaar);
  });

  it("leaves a non-Verhoeff 12-digit id visible in smart mode (negative case)", () => {
    const config = resolveMaskingConfig({ patterns: "in" });
    // Deliberately corrupt a valid Aadhaar's check digit so it fails Verhoeff validation.
    const aadhaar = validAadhaar("23456789012");
    const lastDigit = aadhaar[11];
    const corrupted = `${aadhaar.slice(0, 11)}${lastDigit === "9" ? "8" : "9"}`;
    const text = `order id ${corrupted} confirmed`;
    const result = maskFreeText(text, config);
    expect(result).toContain(corrupted);
  });
});

describe("maskStructuredValue", () => {
  it("masks string leaves nested inside objects and arrays", () => {
    const config = resolveMaskingConfig();
    const input = {
      policyId: "POL-123",
      card: "4111111111111111",
      contacts: ["jane@example.com", "not an email"]
    };
    const result = maskStructuredValue(input, config) as typeof input;
    expect(result.policyId).toBe("POL-123");
    expect(result.card).not.toContain("4111111111111111");
    expect(result.contacts[0]).not.toContain("jane@example.com");
    expect(result.contacts[1]).toBe("not an email");
  });

  it("leaves non-string primitives untouched (negative case)", () => {
    const config = resolveMaskingConfig();
    const input = { count: 42, active: true, missing: null };
    expect(maskStructuredValue(input, config)).toEqual(input);
  });

  it("masks a shapeless secret (CVV) via the key heuristic, which value-shape scanning alone would miss", () => {
    const config = resolveMaskingConfig();
    const input = { cvv: "123" };
    const result = maskStructuredValue(input, config) as typeof input;
    expect(result.cvv).not.toBe("123");
    expect(maskFreeText("123", config)).toBe("123"); // confirms shape-only scanning would have missed it
  });

  it("off mode ignores the key heuristic too (negative case)", () => {
    const config = resolveMaskingConfig({ mode: "off" });
    const input = { cvv: "123" };
    expect(maskStructuredValue(input, config)).toEqual(input);
  });
});

describe("maskJsonText", () => {
  it("masks a shapeless secret (cvv) by key name inside a JSON body", () => {
    const config = resolveMaskingConfig();
    const body = JSON.stringify({
      payment: { cardNumber: "4111111111111111", cvv: "123" },
      referenceId: "123456789012"
    });
    const result = maskJsonText(body, config);
    const parsed = JSON.parse(result);
    expect(parsed.payment.cardNumber).not.toContain("4111111111111111");
    expect(parsed.payment.cvv).not.toBe("123");
    expect(parsed.referenceId).toBe("123456789012"); // negative case: non-Verhoeff, unflagged key
  });

  it("falls back to plain free-text scanning for a non-JSON body", () => {
    const config = resolveMaskingConfig();
    const result = maskJsonText("card=4111111111111111", config);
    expect(result).not.toContain("4111111111111111");
  });

  it("off mode passes the body through unchanged", () => {
    const config = resolveMaskingConfig({ mode: "off" });
    const body = JSON.stringify({ cvv: "123" });
    expect(maskJsonText(body, config)).toBe(body);
  });
});
