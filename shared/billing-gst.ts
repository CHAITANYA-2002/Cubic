import { FOREIGN_POS, GST_STATES, isGstin, round2 } from "./billing";
import type { BillingCurrency } from "./money";
import { invoiceTotals, type GST_MODES, type LineItem } from "./os";

// GSTR-1 sections and the GSTR-3B summary, built from issued invoices and credit notes in a period.
// Columns follow the GSTR-1 offline utility CSV templates. Check them against the template you
// download from the GST portal before the first filing: the portal changes them from time to time.

type GstMode = (typeof GST_MODES)[number];

/** Inter-state supplies to unregistered buyers above this invoice value go to B2CL. Confirm with your CA. */
export const B2CL_LIMIT = 100_000;

export const GSTR1_HEADERS = {
  b2b: ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"],
  b2cl: ["Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
  b2cs: ["Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
  exp: ["Export Type", "Invoice Number", "Invoice date", "Invoice Value", "Port Code", "Shipping Bill Number", "Shipping Bill Date", "Rate", "Taxable Value", "Cess Amount"],
  cdnr: ["GSTIN/UIN of Recipient", "Receiver Name", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Reverse Charge", "Note Supply Type", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"],
  cdnur: ["UR Type", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"],
  hsn: ["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"],
} as const;

export type Gstr1Section = keyof typeof GSTR1_HEADERS;
export type GstCell = string | number;

type Party = { clientName: string; clientGstin: string; clientState: string; clientCountry: string };
type Doc = Party & { items: LineItem[]; gstMode: GstMode; gstRate: number; currency: BillingCurrency; fxToInr: number; placeOfSupply: string };
export type GstInvoice = Doc & { number: string; issueDate: string };
export type GstCreditNote = Doc & { number: string; issueDate: string };
export type GstExpense = { gstInr: number; itcEligible: boolean };

export type Summary3b = {
  outward: { taxable: number; igst: number; cgst: number; sgst: number };
  zeroRated: { taxable: number; igst: number };
  nilRated: { taxable: number };
  itc: { eligible: number; ineligible: number };
  outputTax: number;
  netPayable: number;
  itcCarryForward: number;
};

export type Gstr1 = Record<Gstr1Section, GstCell[][]> & { summary3b: Summary3b; warnings: string[] };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2026-12-05 → 05-Dec-2026, the date form the offline utility reads. */
export const gstDate = (iso: string) => `${iso.slice(8, 10)}-${MONTHS[Number(iso.slice(5, 7)) - 1]}-${iso.slice(0, 4)}`;
export const posLabel = (code: string) => (code ? `${code}-${GST_STATES[code] ?? "Unknown"}` : "");

const isTaxed = (mode: GstMode) => mode === "igst" || mode === "cgst_sgst";
const isExport = (doc: Doc) => doc.gstMode === "export_lut" || (doc.clientCountry !== "" && doc.clientCountry !== "IN");
const posOf = (doc: Doc, businessState: string) => (isExport(doc) ? FOREIGN_POS : doc.placeOfSupply || doc.clientState || businessState);

/** INR figures for one document: taxable value, tax by head and the invoice value. */
function inrTotals(doc: Doc) {
  const t = invoiceTotals(doc);
  const fx = doc.currency === "INR" ? 1 : doc.fxToInr;
  return { taxable: round2(t.subtotal * fx), igst: round2(t.igst * fx), cgst: round2(t.cgst * fx), sgst: round2(t.sgst * fx), value: round2(t.total * fx) };
}

type Kind = "b2b" | "b2cl" | "b2cs" | "exp";
function classify(doc: Doc, businessState: string): Kind {
  if (isExport(doc)) return "exp";
  if (isGstin(doc.clientGstin)) return "b2b";
  const interState = posOf(doc, businessState) !== businessState;
  return interState && inrTotals(doc).value > B2CL_LIMIT ? "b2cl" : "b2cs";
}

const rateOf = (doc: Doc) => (isTaxed(doc.gstMode) ? doc.gstRate : 0);

function invoiceRow(doc: GstInvoice, kind: Kind, businessState: string): GstCell[] | null {
  const t = inrTotals(doc);
  const pos = posLabel(posOf(doc, businessState));
  if (kind === "b2b") return [doc.clientGstin, doc.clientName, doc.number, gstDate(doc.issueDate), t.value, pos, "N", "", "Regular B2B", "", rateOf(doc), t.taxable, 0];
  if (kind === "b2cl") return [doc.number, gstDate(doc.issueDate), t.value, pos, "", rateOf(doc), t.taxable, 0, ""];
  if (kind === "exp") return [doc.gstMode === "export_lut" ? "WOPAY" : "WPAY", doc.number, gstDate(doc.issueDate), t.value, "", "", "", rateOf(doc), t.taxable, 0];
  return null;
}

function creditRow(doc: GstCreditNote, kind: Kind, businessState: string): GstCell[] | null {
  const t = inrTotals(doc);
  const pos = posLabel(posOf(doc, businessState));
  if (kind === "b2b") return [doc.clientGstin, doc.clientName, doc.number, gstDate(doc.issueDate), "C", pos, "N", "Regular B2B", t.value, "", rateOf(doc), t.taxable, 0];
  if (kind === "exp") return [doc.gstMode === "export_lut" ? "EXPWOP" : "EXPWP", doc.number, gstDate(doc.issueDate), "C", pos, t.value, "", rateOf(doc), t.taxable, 0];
  if (kind === "b2cl") return ["B2CL", doc.number, gstDate(doc.issueDate), "C", pos, t.value, "", rateOf(doc), t.taxable, 0];
  return null;
}

/** B2C small supplies are reported net, per place of supply and rate; credit notes reduce them. */
function b2csRows(docs: ReadonlyArray<{ doc: Doc; sign: 1 | -1 }>, businessState: string): GstCell[][] {
  const groups = new Map<string, { pos: string; rate: number; taxable: number }>();
  for (const { doc, sign } of docs) {
    const pos = posOf(doc, businessState);
    const key = `${pos}|${rateOf(doc)}`;
    const prev = groups.get(key) ?? { pos, rate: rateOf(doc), taxable: 0 };
    groups.set(key, { ...prev, taxable: round2(prev.taxable + sign * inrTotals(doc).taxable) });
  }
  return Array.from(groups.values()).map((g) => ["OE", posLabel(g.pos), "", g.rate, g.taxable, 0, ""]);
}

/** SAC summary across every outward document; credit notes are subtracted. */
function hsnRows(docs: ReadonlyArray<{ doc: Doc; sign: 1 | -1 }>): GstCell[][] {
  const groups = new Map<string, { sac: string; rate: number; qty: number; value: number; taxable: number; igst: number; cgst: number; sgst: number }>();
  for (const { doc, sign } of docs) {
    const fx = doc.currency === "INR" ? 1 : doc.fxToInr;
    const rate = rateOf(doc);
    for (const item of doc.items) {
      const taxable = item.qty * item.rateInr * fx * sign;
      const tax = (taxable * rate) / 100;
      // Lines stored before migration 0005 have no sac key at all.
      const sac = item.sac ?? "";
      const key = `${sac}|${rate}`;
      const prev = groups.get(key) ?? { sac, rate, qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
      groups.set(key, {
        ...prev,
        qty: prev.qty + item.qty * sign,
        value: prev.value + taxable + tax,
        taxable: prev.taxable + taxable,
        igst: prev.igst + (doc.gstMode === "igst" ? tax : 0),
        cgst: prev.cgst + (doc.gstMode === "cgst_sgst" ? tax / 2 : 0),
        sgst: prev.sgst + (doc.gstMode === "cgst_sgst" ? tax / 2 : 0),
      });
    }
  }
  return Array.from(groups.values()).map((g) => [g.sac, "", "NA", round2(g.qty), round2(g.value), g.rate, round2(g.taxable), round2(g.igst), round2(g.cgst), round2(g.sgst), 0]);
}

function summarise(invoices: readonly Doc[], credits: readonly Doc[], expenses: readonly GstExpense[]): Summary3b {
  const signed = [...invoices.map((doc) => ({ doc, sign: 1 })), ...credits.map((doc) => ({ doc, sign: -1 }))];
  const pick = (match: (doc: Doc) => boolean, key: "taxable" | "igst" | "cgst" | "sgst") =>
    round2(signed.filter(({ doc }) => match(doc)).reduce((total, { doc, sign }) => total + sign * inrTotals(doc)[key], 0));
  const domestic = (doc: Doc) => !isExport(doc) && isTaxed(doc.gstMode);
  const outward = { taxable: pick(domestic, "taxable"), igst: pick(domestic, "igst"), cgst: pick(domestic, "cgst"), sgst: pick(domestic, "sgst") };
  const zeroRated = { taxable: pick(isExport, "taxable"), igst: pick(isExport, "igst") };
  const nilRated = { taxable: pick((doc) => !isExport(doc) && !isTaxed(doc.gstMode), "taxable") };
  const itc = {
    eligible: round2(expenses.filter((e) => e.itcEligible).reduce((total, e) => total + e.gstInr, 0)),
    ineligible: round2(expenses.filter((e) => !e.itcEligible).reduce((total, e) => total + e.gstInr, 0)),
  };
  const outputTax = round2(outward.igst + outward.cgst + outward.sgst + zeroRated.igst);
  return { outward, zeroRated, nilRated, itc, outputTax, netPayable: Math.max(0, round2(outputTax - itc.eligible)), itcCarryForward: Math.max(0, round2(itc.eligible - outputTax)) };
}

function warningsFor(invoices: readonly GstInvoice[], credits: readonly GstCreditNote[]): string[] {
  const docs = [...invoices, ...credits];
  const noSac = docs.filter((d) => d.items.some((item) => !item.sac)).map((d) => d.number);
  const badGstin = docs.filter((d) => d.clientGstin && !isGstin(d.clientGstin)).map((d) => d.number);
  const noState = docs.filter((d) => !isExport(d) && !d.placeOfSupply && !d.clientState).map((d) => d.number);
  return [
    noSac.length ? `Lines without a SAC code: ${noSac.join(", ")}` : "",
    badGstin.length ? `Client GSTIN looks invalid, reported as B2C: ${badGstin.join(", ")}` : "",
    noState.length ? `No place of supply, assumed your own state: ${noState.join(", ")}` : "",
  ].filter(Boolean);
}

/** Every GSTR-1 section plus the 3B summary for the documents of one period. */
export function gstr1Rows(input: { invoices: readonly GstInvoice[]; creditNotes: readonly GstCreditNote[]; expenses: readonly GstExpense[]; businessState: string }): Gstr1 {
  const { businessState } = input;
  const out: Record<Gstr1Section, GstCell[][]> = { b2b: [], b2cl: [], b2cs: [], exp: [], cdnr: [], cdnur: [], hsn: [] };
  const small: Array<{ doc: Doc; sign: 1 | -1 }> = [];
  for (const doc of input.invoices) {
    const kind = classify(doc, businessState);
    const row = invoiceRow(doc, kind, businessState);
    if (row) out[kind].push(row);
    else small.push({ doc, sign: 1 });
  }
  for (const doc of input.creditNotes) {
    const kind = classify(doc, businessState);
    const row = creditRow(doc, kind, businessState);
    if (row) out[kind === "b2b" ? "cdnr" : "cdnur"].push(row);
    else small.push({ doc, sign: -1 });
  }
  out.b2cs = b2csRows(small, businessState);
  out.hsn = hsnRows([...input.invoices.map((doc) => ({ doc, sign: 1 as const })), ...input.creditNotes.map((doc) => ({ doc, sign: -1 as const }))]);
  return { ...out, summary3b: summarise(input.invoices, input.creditNotes, input.expenses), warnings: warningsFor(input.invoices, input.creditNotes) };
}

/** CSV for the offline utility: numbers stay numbers; text that could start a formula is neutralised. */
export function gstCsv(headers: readonly string[], rows: readonly GstCell[][]): string {
  const cell = (value: GstCell) => {
    if (typeof value === "number") return String(value);
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [headers.map(cell), ...rows.map((row) => row.map(cell))].map((row) => row.join(",")).join("\n");
}
