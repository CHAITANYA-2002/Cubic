import { describe, expect, it } from "vitest";
import { documentInput, dueRules, monthOf, shiftDueDate, type RecurringRule } from "./extras";

const rule = (over: Partial<RecurringRule> = {}): RecurringRule => ({ invoiceId: 1, dayOfMonth: 1, lastMonth: "2026-12", active: true, ...over });

describe("recurring invoices", () => {
  it("does not issue twice in the same month", () => {
    expect(dueRules([rule()], "2026-12-22")).toEqual([]);
  });

  it("issues once the month changes and the day has come", () => {
    expect(dueRules([rule()], "2027-01-01")).toHaveLength(1);
    expect(dueRules([rule({ dayOfMonth: 5 })], "2027-01-04")).toEqual([]);
    expect(dueRules([rule({ dayOfMonth: 5 })], "2027-01-05")).toHaveLength(1);
  });

  it("skips paused rules", () => {
    expect(dueRules([rule({ active: false })], "2027-02-01")).toEqual([]);
  });

  it("keeps the payment gap when copying", () => {
    expect(shiftDueDate("2026-12-01", "2026-12-16", "2027-01-01")).toBe("2027-01-16");
    expect(shiftDueDate("2026-12-01", "", "2027-01-01")).toBe("");
    expect(shiftDueDate("2026-12-10", "2026-12-01", "2027-01-01")).toBe("");
  });

  it("reads the month from a date", () => {
    expect(monthOf("2026-12-22")).toBe("2026-12");
  });
});

describe("client documents", () => {
  it("accepts https links", () => {
    expect(documentInput.parse({ title: "SOW", url: "https://drive.google.com/x" }).kind).toBe("Other");
  });

  it("rejects script and file links", () => {
    expect(() => documentInput.parse({ title: "SOW", url: "javascript:alert(1)" })).toThrow();
    expect(() => documentInput.parse({ title: "SOW", url: "file:///C:/secret.txt" })).toThrow();
  });
});
