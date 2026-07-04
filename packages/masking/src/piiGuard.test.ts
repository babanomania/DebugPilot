import { describe, expect, it } from "vitest";
import { guardUserPII } from "./piiGuard.js";

describe("guardUserPII", () => {
  it("drops email/name/phone keys by default", () => {
    const result = guardUserPII({
      id: "u1",
      email: "jane@example.com",
      name: "Jane Doe",
      phone: "9876543210",
      cohort: "beta"
    });
    expect(result.sanitized).toEqual({ id: "u1", cohort: "beta" });
    expect(result.droppedKeys.sort()).toEqual(["email", "name", "phone"]);
  });

  it("is case-insensitive about the dropped key names", () => {
    const result = guardUserPII({ id: "u1", Email: "jane@example.com" });
    expect(result.sanitized).toEqual({ id: "u1" });
    expect(result.droppedKeys).toEqual(["Email"]);
  });

  it("keeps unrelated custom keys untouched (negative case)", () => {
    const result = guardUserPII({ id: "u1", cohort: "beta", plan: "pro" });
    expect(result.sanitized).toEqual({ id: "u1", cohort: "beta", plan: "pro" });
    expect(result.droppedKeys).toEqual([]);
  });

  it("keeps PII keys when allowPII: true is explicitly set, and strips the marker itself", () => {
    const result = guardUserPII({ id: "u1", email: "jane@example.com", allowPII: true });
    expect(result.sanitized).toEqual({ id: "u1", email: "jane@example.com" });
    expect(result.droppedKeys).toEqual([]);
  });
});
