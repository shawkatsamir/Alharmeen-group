import { describe, expect, it } from "vitest";
import { isAuthorizedBrand } from "./authorized-brands";

describe("isAuthorizedBrand", () => {
  it("accepts the confirmed brands whatever the slug casing", () => {
    expect(isAuthorizedBrand("lg")).toBe(true);
    expect(isAuthorizedBrand("Midea")).toBe(true);
    expect(isAuthorizedBrand(" elaraby ")).toBe(true);
    expect(isAuthorizedBrand("FRESH")).toBe(true);
  });

  it("rejects brands whose authorization is unconfirmed", () => {
    for (const slug of ["sharp", "tornado", "toshiba", "samsung", "hitachi"]) {
      expect(isAuthorizedBrand(slug)).toBe(false);
    }
  });

  it("rejects a missing brand", () => {
    expect(isAuthorizedBrand(null)).toBe(false);
    expect(isAuthorizedBrand(undefined)).toBe(false);
    expect(isAuthorizedBrand("")).toBe(false);
  });
});
