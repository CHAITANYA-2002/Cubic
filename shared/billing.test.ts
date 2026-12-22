import { describe, expect, it } from "vitest";
import {
  billingSettingsInput,
  canTransition,
  creditableRemaining,
  creditNoteInput,
  creditNoteNumberFormat,
  deriveGstMode,
  deriveInvoiceStatus,
  financialYear,
  fyQuarter,
  invoiceBalance,
  invoiceTaxError,
  legalMoves,
  milestoneInvoiceDraft,
  paymentInput,
  periodRange,
  placeOfSupply,
  quoteStatus,
  receivableSummary,
  statementLines,
  tdsRegister,
  type StatementInvoice,
} from "./billing";
import { gstCsv, gstDate, gstr1Rows, posLabel, type GstCreditNote, type GstInvoice } from "./billing-gst";
import { invoiceTotals } from "./os";

const items = (rate: number, sac = "998314") => [{ description: "Work", qty: 1, rateInr: rate, sac }];

describe("canTransition", () => {
  it("lets an invoice leave Draft only by being issued", () => {
    expect(canTransition("invoice", "Draft", "Sent")).toBe(true);
    expect(canTransition("invoice", "Draft", "Paid")).toBe(false);
    expect(canTransition("invoice", "Draft", "Cancelled")).toBe(false);
  });

  it("never sends anything back to Draft", () => {
    for (const from of ["Sent", "Part-paid", "Paid", "Cancelled"] as const) expect(canTransition("invoice", from, "Draft")).toBe(false);
    for (const from of ["Sent", "Accepted", "Declined", "Cancelled"] as const) expect(canTransition("quote", from, "Draft")).toBe(false);
  });

  it("blocks cancel once payments exist", () => {
    expect(canTransition("invoice", "Sent", "Cancelled")).toBe(true);
    expect(canTransition("invoice", "Sent", "Cancelled", { hasPayments: true })).toBe(false);
    expect(canTransition("invoice", "Part-paid", "Cancelled")).toBe(false);
  });

  it("keeps Cancelled, Paid and decided quotes final", () => {
    expect(canTransition("invoice", "Cancelled", "Sent")).toBe(false);
    expect(canTransition("invoice", "Cancelled", "Paid")).toBe(false);
    expect(canTransition("invoice", "Paid", "Sent")).toBe(false);
    expect(canTransition("quote", "Declined", "Accepted")).toBe(false);
    expect(canTransition("quote", "Accepted", "Cancelled")).toBe(false);
  });

  it("allows quote decisions only from Sent, and never invoice-only statuses on quotes", () => {
    expect(legalMoves("quote", "Sent")).toEqual(["Accepted", "Declined", "Cancelled"]);
    expect(canTransition("quote", "Draft", "Accepted")).toBe(false);
    expect(canTransition("quote", "Sent", "Paid")).toBe(false);
    expect(canTransition("invoice", "Sent", "Accepted")).toBe(false);
  });

  it("treats the mark-paid shortcut as legal from Sent and Part-paid", () => {
    expect(legalMoves("invoice", "Sent", { hasPayments: true })).toEqual(["Paid"]);
    expect(legalMoves("invoice", "Part-paid")).toEqual(["Paid"]);
  });
});

describe("invoiceBalance and deriveInvoiceStatus", () => {
  const invoice = { items: items(100_000), gstMode: "cgst_sgst" as const, gstRate: 18 };

  it("counts payments, TDS and credit notes against the total", () => {
    const balance = invoiceBalance(invoice, [{ amount: 50_000, tds: 10_000 }], [{ items: items(10_000), gstMode: "cgst_sgst", gstRate: 18 }]);
    expect(balance).toEqual({ total: 118_000, paid: 50_000, tds: 10_000, credited: 11_800, settled: 71_800, balance: 46_200 });
    expect(deriveInvoiceStatus("Sent", balance)).toBe("Part-paid");
  });

  it("is Paid when settled with a payment and TDS", () => {
    const balance = invoiceBalance(invoice, [{ amount: 108_000, tds: 10_000 }]);
    expect(balance.balance).toBe(0);
    expect(deriveInvoiceStatus("Part-paid", balance)).toBe("Paid");
  });

  it("returns to Sent when the only payment is deleted", () => {
    expect(deriveInvoiceStatus("Paid", invoiceBalance(invoice, []))).toBe("Sent");
  });

  it("cancels by credit when credit notes alone settle it", () => {
    const balance = invoiceBalance(invoice, [], [invoice]);
    expect(deriveInvoiceStatus("Sent", balance)).toBe("Cancelled");
  });

  it("never moves Draft or Cancelled", () => {
    expect(deriveInvoiceStatus("Draft", invoiceBalance(invoice, [{ amount: 1, tds: 0 }]))).toBe("Draft");
    expect(deriveInvoiceStatus("Cancelled", invoiceBalance(invoice, []))).toBe("Cancelled");
  });

  it("limits credit to the uncredited value", () => {
    expect(creditableRemaining(invoice, [{ items: items(40_000), gstMode: "cgst_sgst", gstRate: 18 }])).toBe(70_800);
  });
});

describe("GST head", () => {
  it("derives the four cases", () => {
    expect(deriveGstMode({ registered: false, businessState: "08", clientCountry: "IN", clientState: "08" })).toBe("none");
    expect(deriveGstMode({ registered: true, businessState: "08", clientCountry: "IN", clientState: "08" })).toBe("cgst_sgst");
    expect(deriveGstMode({ registered: true, businessState: "08", clientCountry: "IN", clientState: "27" })).toBe("igst");
    expect(deriveGstMode({ registered: true, businessState: "08", clientCountry: "US", clientState: "" })).toBe("export_lut");
    expect(deriveGstMode({ registered: false, businessState: "", clientCountry: "GB", clientState: "" })).toBe("none");
  });

  it("charges no tax on an export under LUT", () => {
    expect(invoiceTotals({ items: items(1000), gstMode: "export_lut", gstRate: 18 })).toMatchObject({ tax: 0, igst: 0, total: 1000 });
  });

  it("uses 96 as the place of supply for a foreign client", () => {
    expect(placeOfSupply({ clientCountry: "US", clientState: "" })).toBe("96");
    expect(placeOfSupply({ clientCountry: "IN", clientState: "27" })).toBe("27");
  });

  it("validates currency against the GST head and the LUT", () => {
    const base = { kind: "invoice" as const, issueDate: "2026-12-01", gstin: "08ABCDE1234F1Z5", lutArn: "AD081226000001X", lutFy: "26-27" };
    expect(invoiceTaxError({ ...base, currency: "USD", gstMode: "igst" })).toMatch(/Foreign-currency/);
    expect(invoiceTaxError({ ...base, currency: "USD", gstMode: "export_lut" })).toBeNull();
    expect(invoiceTaxError({ ...base, currency: "USD", gstMode: "none" })).toBeNull();
    expect(invoiceTaxError({ ...base, currency: "INR", gstMode: "cgst_sgst", gstin: "" })).toMatch(/GSTIN/);
    expect(invoiceTaxError({ ...base, currency: "USD", gstMode: "export_lut", lutArn: "" })).toMatch(/LUT ARN/);
    expect(invoiceTaxError({ ...base, currency: "USD", gstMode: "export_lut", lutFy: "25-26" })).toMatch(/FY 25-26/);
    expect(invoiceTaxError({ ...base, kind: "quote", currency: "USD", gstMode: "export_lut", lutArn: "" })).toBeNull();
  });
});

describe("dates and numbering", () => {
  it("finds the FY and its quarter", () => {
    expect(financialYear("2027-03-31")).toBe("26-27");
    expect(fyQuarter("2026-04-01")).toEqual({ fy: "26-27", quarter: 1 });
    expect(fyQuarter("2026-12-22")).toEqual({ fy: "26-27", quarter: 3 });
    expect(fyQuarter("2027-02-10")).toEqual({ fy: "26-27", quarter: 4 });
  });

  it("parses return periods", () => {
    expect(periodRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(periodRange("FY26-27-Q3")).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(periodRange("FY26-27-Q4")).toEqual({ from: "2027-01-01", to: "2027-03-31" });
    expect(periodRange("FY26-27")).toEqual({ from: "2026-04-01", to: "2027-03-31" });
    expect(periodRange("FY26-28-Q1")).toBeNull();
    expect(periodRange("2026-13")).toBeNull();
  });

  it("numbers credit notes in their own series", () => {
    expect(creditNoteNumberFormat("CT", "26-27", 7)).toBe("CT-CN/26-27/007");
  });
});

describe("quotes", () => {
  it("reads a Sent quote past its valid-until date as Expired", () => {
    expect(quoteStatus({ kind: "quote", status: "Sent", dueDate: "2026-12-01" }, "2026-12-22")).toBe("Expired");
    expect(quoteStatus({ kind: "quote", status: "Sent", dueDate: "2026-12-22" }, "2026-12-22")).toBe("Sent");
    expect(quoteStatus({ kind: "quote", status: "Accepted", dueDate: "2026-12-01" }, "2026-12-22")).toBe("Accepted");
    expect(quoteStatus({ kind: "invoice", status: "Sent", dueDate: "2026-12-01" }, "2026-12-22")).toBe("Sent");
  });
});

describe("milestone invoice draft", () => {
  it("derives GST, due date, SAC and the milestone link", () => {
    const draft = milestoneInvoiceDraft({
      project: { id: 4, name: "Site", clientId: 2, currency: "INR", dealId: 9 },
      milestone: { id: "m1", title: "Design", amountInr: 40_000 },
      client: { country: "IN", stateCode: "27" },
      gstin: "08ABCDE1234F1Z5",
      paymentTermsDays: 15,
      billing: { businessStateCode: "", defaultSac: "998314" },
      issueDate: "2026-12-22",
    });
    expect(draft).toMatchObject({ gstMode: "igst", dueDate: "2027-01-06", milestoneId: "m1", dealId: 9, placeOfSupply: "27", status: "Draft" });
    expect(draft.items[0]).toEqual({ description: "Site — Design", qty: 1, rateInr: 40_000, sac: "998314" });
  });
});

describe("inputs", () => {
  it("requires an amount or TDS on a payment", () => {
    expect(paymentInput.safeParse({ date: "2026-12-01" }).success).toBe(false);
    expect(paymentInput.parse({ date: "2026-12-01", tds: "1000.456" }).tds).toBe(1000.46);
  });

  it("requires lines or full on a credit note", () => {
    expect(creditNoteInput.safeParse({ issueDate: "2026-12-01", reason: "Scope cut" }).success).toBe(false);
    expect(creditNoteInput.safeParse({ issueDate: "2026-12-01", reason: "Scope cut", full: true }).success).toBe(true);
  });

  it("defaults the billing doc to blanks, never invented values", () => {
    expect(billingSettingsInput.parse({})).toMatchObject({ businessStateCode: "", defaultSac: "", gstScheme: "", lutArn: "", foreign: { account: "" } });
  });
});

describe("tdsRegister", () => {
  it("groups by FY quarter and client in INR, counting missing certificates", () => {
    const rows = tdsRegister([
      { date: "2026-10-05", clientId: 1, clientName: "Acme", tds: 1000, fxToInr: 1, tdsCertificate: false },
      { date: "2026-11-05", clientId: 1, clientName: "Acme", tds: 500, fxToInr: 1, tdsCertificate: true },
      { date: "2026-05-05", clientId: 1, clientName: "Acme", tds: 200, fxToInr: 1, tdsCertificate: false },
      { date: "2026-11-05", clientId: 2, clientName: "Beta", tds: 0, fxToInr: 1, tdsCertificate: false },
    ]);
    expect(rows).toEqual([
      { fy: "26-27", quarter: 3, clientId: 1, clientName: "Acme", tdsInr: 1500, payments: 2, certificatesPending: 1 },
      { fy: "26-27", quarter: 1, clientId: 1, clientName: "Acme", tdsInr: 200, payments: 1, certificatesPending: 1 },
    ]);
  });
});

describe("statementLines", () => {
  const inv = (id: number, issueDate: string, rate: number, extra: Partial<StatementInvoice> = {}): StatementInvoice => ({
    id, kind: "invoice", number: `CT/26-27/00${id}`, issueDate, dueDate: "", status: "Sent", currency: "INR", items: items(rate), gstMode: "none", gstRate: 18, ...extra,
  });

  it("runs a balance per currency with an opening balance", () => {
    const sections = statementLines({
      invoices: [inv(1, "2026-09-01", 10_000), inv(2, "2026-11-01", 5_000), inv(3, "2026-11-02", 100, { currency: "USD" }), inv(4, "2026-11-03", 999, { status: "Draft" })],
      payments: [{ invoiceId: 1, date: "2026-11-05", amount: 9_000, tds: 1_000, method: "NEFT/IMPS", reference: "UTR1" }],
      creditNotes: [{ invoiceId: 2, number: "CT-CN/26-27/001", issueDate: "2026-11-10", items: items(500), gstMode: "none", gstRate: 18 }],
      from: "2026-10-01",
      to: "2026-12-31",
    });
    const inr = sections.find((s) => s.currency === "INR")!;
    expect(inr.opening).toBe(10_000);
    expect(inr.lines.map((l) => [l.kind, l.balance])).toEqual([["invoice", 15_000], ["payment", 6_000], ["tds", 5_000], ["credit", 4_500]]);
    expect(inr.closing).toBe(4_500);
    expect(sections.find((s) => s.currency === "USD")?.closing).toBe(100);
  });
});

describe("receivableSummary", () => {
  it("flags pause work after 15 days overdue", () => {
    const summary = receivableSummary([{ dueDate: "2026-12-01", currency: "INR", balance: 1000 }, { dueDate: "2026-12-30", currency: "INR", balance: 500 }], "2026-12-22");
    expect(summary).toEqual({ byCurrency: [{ currency: "INR", balance: 1500, overdue: 1000 }], oldestOverdueDays: 21, pauseWork: true });
  });
});

describe("gstr1Rows", () => {
  const party = { clientName: "Acme", clientGstin: "27ABCDE1234F1Z5", clientState: "27", clientCountry: "IN" };
  const doc = (number: string, over: Partial<GstInvoice>): GstInvoice => ({
    ...party, number, issueDate: "2026-12-05", items: items(100_000), gstMode: "igst", gstRate: 18, currency: "INR", fxToInr: 1, placeOfSupply: "27", ...over,
  });

  const result = gstr1Rows({
    businessState: "08",
    invoices: [
      doc("CT/26-27/001", {}),
      doc("CT/26-27/002", { clientGstin: "", clientName: "Jane", clientState: "08", placeOfSupply: "08", gstMode: "cgst_sgst", items: items(10_000) }),
      doc("CT/26-27/003", { clientGstin: "", clientName: "Bob", items: items(200_000) }),
      doc("CT/26-27/004", { clientGstin: "", clientCountry: "US", clientState: "", placeOfSupply: "96", gstMode: "export_lut", currency: "USD", fxToInr: 85, items: items(1_000) }),
    ],
    creditNotes: [{ ...doc("CT-CN/26-27/001", { items: items(10_000) }) } as GstCreditNote],
    expenses: [{ gstInr: 5_000, itcEligible: true }, { gstInr: 700, itcEligible: false }],
  });

  it("puts each invoice in its section", () => {
    expect(result.b2b).toEqual([["27ABCDE1234F1Z5", "Acme", "CT/26-27/001", "05-Dec-2026", 118_000, "27-Maharashtra", "N", "", "Regular B2B", "", 18, 100_000, 0]]);
    expect(result.b2cl.map((r) => r[0])).toEqual(["CT/26-27/003"]);
    expect(result.b2cs).toEqual([["OE", "08-Rajasthan", "", 18, 10_000, 0, ""]]);
    expect(result.exp).toEqual([["WOPAY", "CT/26-27/004", "05-Dec-2026", 85_000, "", "", "", 0, 85_000, 0]]);
    expect(result.cdnr.map((r) => [r[2], r[4], r[8]])).toEqual([["CT-CN/26-27/001", "C", 11_800]]);
  });

  it("summarises SAC and 3B net of credit notes and ITC", () => {
    expect(result.hsn).toEqual([
      ["998314", "", "NA", 2, 354_000, 18, 300_000, 52_200, 900, 900, 0],
      ["998314", "", "NA", 1, 85_000, 0, 85_000, 0, 0, 0, 0],
    ]);
    expect(result.summary3b.outward).toEqual({ taxable: 300_000, igst: 52_200, cgst: 900, sgst: 900 });
    expect(result.summary3b.zeroRated).toEqual({ taxable: 85_000, igst: 0 });
    expect(result.summary3b.itc).toEqual({ eligible: 5_000, ineligible: 700 });
    expect(result.summary3b.netPayable).toBe(49_000);
    expect(result.warnings).toEqual([]);
  });

  it("treats lines stored before 0005 (no sac key) as blank SAC", () => {
    const legacy = doc("CT/26-27/009", { items: [{ description: "Old", qty: 1, rateInr: 1000 } as never] });
    const rows = gstr1Rows({ businessState: "08", invoices: [legacy], creditNotes: [], expenses: [] });
    expect(rows.hsn[0][0]).toBe("");
    expect(rows.warnings[0]).toMatch(/CT\/26-27\/009/);
  });

  it("formats dates, places and CSV for the offline utility", () => {
    expect(gstDate("2027-01-09")).toBe("09-Jan-2027");
    expect(posLabel("96")).toBe("96-Other Country");
    expect(gstCsv(["A", "B"], [["=x", -5]])).toBe('"A","B"\n"\'=x",-5');
  });
});

describe("receivable status helpers", () => {
  it("leaves pause off within 15 days", () => {
    expect(receivableSummary([{ dueDate: "2026-12-10", currency: "USD", balance: 10 }], "2026-12-22").pauseWork).toBe(false);
  });
});
