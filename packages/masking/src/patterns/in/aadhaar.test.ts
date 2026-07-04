import { describe, expect, it } from "vitest";
import { computeVerhoeffCheckDigit } from "../../verhoeff.js";
import { aadhaarDetector } from "./aadhaar.js";

function validAadhaar(base11: string): string {
  return `${base11}${computeVerhoeffCheckDigit(base11)}`;
}

describe("aadhaarDetector", () => {
  it("matches a 12-digit number with a valid Verhoeff check digit", () => {
    expect(aadhaarDetector.test(validAadhaar("23456789012"))).toBe(true);
  });

  it("matches when grouped as 4-4-4 with spaces", () => {
    const aadhaar = validAadhaar("23456789012");
    const grouped = `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8, 12)}`;
    expect(aadhaarDetector.test(grouped)).toBe(true);
  });

  it("does not match a 12-digit non-Verhoeff order id (negative case)", () => {
    // This is exactly the negative case called out in PLAN.md Phase 2 acceptance.
    expect(aadhaarDetector.test("123456789012")).toBe(false);
  });

  it("does not match an 11 or 13 digit number even with a plausible check digit (negative case)", () => {
    const aadhaar = validAadhaar("23456789012");
    expect(aadhaarDetector.test(aadhaar.slice(0, 11))).toBe(false);
    expect(aadhaarDetector.test(`${aadhaar}1`)).toBe(false);
  });

  it("scans free text and finds an embedded valid Aadhaar without flagging a nearby non-Verhoeff number", () => {
    const aadhaar = validAadhaar("98765432109");
    const text = `aadhaar: ${aadhaar}, order: 123456789012`;
    const spans = aadhaarDetector.scan(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe(aadhaar);
  });
});
