import { describe, expect, it } from "vitest";
import { clientInput, dealInput, invoiceInput, invoiceTotals, isInvoiceOverdue } from "./os";
import { can } from "./team";

const items = [{ description: "Build", qty: 2, rateInr: 500, sac: "" }];

describe("invoiceTotals", () => {
  it("taxes only the two domestic heads", () => {
    expect(invoiceTotals({ items, gstMode: "igst", gstRate: 18 })).toMatchObject({ subtotal: 1000, igst: 180, tax: 180, total: 1180 });
    expect(invoiceTotals({ items, gstMode: "cgst_sgst", gstRate: 18 })).toMatchObject({ cgst: 90, sgst: 90, total: 1180 });
  });

  it("charges no IGST on an export under LUT", () => {
    expect(invoiceTotals({ items, gstMode: "export_lut", gstRate: 18 })).toMatchObject({ igst: 0, tax: 0, total: 1000 });
  });
});

describe("isInvoiceOverdue", () => {
  const base = { kind: "invoice" as const, dueDate: "2026-12-01" };
  it("counts Sent and Part-paid as outstanding", () => {
    expect(isInvoiceOverdue({ ...base, status: "Sent" }, "2026-12-22")).toBe(true);
    expect(isInvoiceOverdue({ ...base, status: "Part-paid" }, "2026-12-22")).toBe(true);
    expect(isInvoiceOverdue({ ...base, status: "Paid" }, "2026-12-22")).toBe(false);
  });
});

describe("0005 input defaults", () => {
  it("keeps old payloads valid with INR and empty references", () => {
    const deal = dealInput.parse({ title: "Old deal" });
    expect(deal).toMatchObject({ currency: "INR", valueForeign: 0, contactId: null, lostReasonCode: "" });
    const client = clientInput.parse({ name: "Old client" });
    expect(client).toMatchObject({ stage: "Client", country: "IN", stateCode: "", warmth: 0, assignedTo: null });
    const invoice = invoiceInput.parse({ clientId: 1, issueDate: "2026-12-22", items: [{ description: "x", qty: 1, rateInr: 1 }] });
    expect(invoice).toMatchObject({ currency: "INR", fxToInr: 1, dealId: null, milestoneId: "", placeOfSupply: "" });
    expect(invoice.items[0].sac).toBe("");
  });
});

describe("areas", () => {
  it("gives the audit log to the owner only and care to delivery", () => {
    expect(can("owner", "audit")).toBe(true);
    expect(can("admin", "audit")).toBe(false);
    expect(can("admin", "reports")).toBe(true);
    expect(can("delivery", "care")).toBe(true);
    expect(can("sales", "care")).toBe(false);
  });
});
