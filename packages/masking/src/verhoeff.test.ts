import { describe, expect, it } from "vitest";
import { computeVerhoeffCheckDigit, isVerhoeffValid } from "./verhoeff.js";

describe("Verhoeff checksum", () => {
  it("matches the well-known Wikipedia worked example (236 -> check digit 3)", () => {
    expect(computeVerhoeffCheckDigit("236")).toBe(3);
    expect(isVerhoeffValid("2363")).toBe(true);
  });

  it("round-trips: any generated check digit validates", () => {
    for (const base of ["123456789012", "999999999999", "000000000001", "864209753186"]) {
      const check = computeVerhoeffCheckDigit(base);
      expect(isVerhoeffValid(`${base}${check}`)).toBe(true);
    }
  });

  it("rejects a number with a corrupted digit", () => {
    const base = "234567890123";
    const check = computeVerhoeffCheckDigit(base);
    const valid = `${base}${check}`;
    const replacement = valid[5] === "9" ? "0" : "9";
    const corrupted = `${valid.slice(0, 5)}${replacement}${valid.slice(6)}`;
    expect(corrupted).not.toBe(valid);
    expect(isVerhoeffValid(corrupted)).toBe(false);
  });

  it("rejects non-numeric input", () => {
    expect(isVerhoeffValid("12a456789013")).toBe(false);
  });
});
