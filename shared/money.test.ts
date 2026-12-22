import { describe, expect, it } from "vitest";
import { formatMoney, fxInput, rateFor, toInr } from "./money";

describe("money", () => {
  const fx = fxInput.parse({ USD: 85 });

  it("treats INR as rate 1 and refuses unset rates", () => {
    expect(rateFor(fx, "INR")).toBe(1);
    expect(rateFor(fx, "USD")).toBe(85);
    expect(() => rateFor(fx, "GBP")).toThrow(/GBP/);
  });

  it("defaults every rate to 0 (not set)", () => {
    expect(fxInput.parse({})).toEqual({ USD: 0, GBP: 0, EUR: 0, updatedAt: "" });
  });

  it("converts to INR rounded to paise", () => {
    expect(toInr(10.5, 85.123)).toBe(893.79);
  });

  it("formats in the currency's own locale", () => {
    expect(formatMoney(1500, "USD")).toBe("$1,500.00");
    expect(formatMoney(150000, "INR")).toContain("1,50,000");
  });
});
