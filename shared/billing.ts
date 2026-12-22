import { z } from "zod";
import type { BillingCurrency } from "./money";
import { invoiceTotals, lineItemInput, type GST_MODES, type Invoice, type InvoiceInput, type LineItem } from "./os";

// M3 Billing and GST: pure rules shared by the server, the admin UI and the portal.
// Amounts are in the document's own currency unless a name ends in Inr.

export const PAYMENT_METHODS = ["UPI", "NEFT/IMPS", "RTGS", "Cheque", "Cash", "Wire", "Wise", "Payoneer", "PayPal", "Stripe", "Other"] as const;
export const GST_SCHEMES = ["", "monthly", "qrmp"] as const;
export const QUOTE_DECISIONS = ["Accepted", "Declined"] as const;
/** Work pauses when the oldest unpaid invoice is this many days past due (finance-legal playbook). */
export const PAUSE_AFTER_DAYS = 15;
/** FX rates older than this show a warning in Settings and on foreign invoices. */
export const FX_STALE_DAYS = 30;
/** GST code for a place of supply outside India. */
export const FOREIGN_POS = "96";

/** GST state codes (first two digits of a GSTIN). 96 = other country, 97 = other territory. */
export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands",
  "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh", "96": "Other Country", "97": "Other Territory",
};

type Status = Invoice["status"];
type Kind = Invoice["kind"];
type GstMode = (typeof GST_MODES)[number];
type Taxable = Pick<InvoiceInput, "items" | "gstMode" | "gstRate">;

export const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = <T>(rows: readonly T[], pick: (row: T) => number) => round2(rows.reduce((total, row) => total + pick(row), 0));

// ---------------------------------------------------------------- inputs

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const amount = z.coerce.number().min(0).max(1_000_000_000).transform(round2);
const stateCode = z.string().regex(/^\d{2}$/, "Use the 2-digit GST state code").or(z.literal(""));
const sac = z.string().regex(/^\d{4,8}$/, "SAC is 4 to 8 digits").or(z.literal(""));

export const paymentInput = z
  .object({
    date: isoDate,
    amount: amount.default(0),
    tds: amount.default(0),
    method: z.enum(PAYMENT_METHODS).or(z.literal("")).default(""),
    reference: text(120).default(""),
    inrReceived: amount.default(0),
    bankChargesInr: amount.default(0),
    firaRef: text(80).default(""),
    tdsCertificate: z.boolean().default(false),
    notes: text(400).default(""),
  })
  .refine((p) => p.amount + p.tds > 0, { message: "Enter the amount received or the TDS withheld", path: ["amount"] });

export const paymentPatchInput = z.object({
  tdsCertificate: z.boolean().optional(),
  reference: text(120).optional(),
  firaRef: text(80).optional(),
  notes: text(400).optional(),
});

export const creditNoteInput = z
  .object({
    issueDate: isoDate,
    reason: text(300).min(3, "Give the reason for the credit note"),
    full: z.boolean().default(false),
    items: z.array(lineItemInput).max(50).default([]),
  })
  .refine((v) => v.full || v.items.length > 0, { message: "Add the lines to credit, or credit the full invoice", path: ["items"] });

export const decisionInput = z.object({ decision: z.enum(QUOTE_DECISIONS), note: text(400).default("") });
export const portalDecisionInput = z.object({ decision: z.enum(QUOTE_DECISIONS), name: text(100).min(2, "Type your name") });
export const milestoneInvoiceInput = z.object({
  projectId: z.coerce.number().int().positive(),
  milestoneId: z.string().trim().min(1).max(40),
});

export const foreignAccountInput = z.object({
  beneficiary: text(120).default(""),
  bank: text(120).default(""),
  swift: text(20).default(""),
  account: text(40).default(""),
  routing: text(40).default(""),
  address: text(300).default(""),
  notes: text(400).default(""),
});

/** The `billing` app doc. Never holds a secret; account numbers are masked in the audit log. */
export const billingSettingsInput = z.object({
  businessStateCode: stateCode.default(""),
  defaultSac: sac.default(""),
  gstScheme: z.enum(GST_SCHEMES).default(""),
  lutArn: text(30).default(""),
  lutFy: z.string().regex(/^\d{2}-\d{2}$/, "Use the FY form 26-27").or(z.literal("")).default(""),
  iec: text(20).default(""),
  foreign: foreignAccountInput.default({}),
});

export type PaymentInput = z.infer<typeof paymentInput>;
export type Payment = PaymentInput & { id: number; invoiceId: number; clientId: number; createdBy: number | null; createdAt: string };
export type CreditNote = {
  id: number;
  number: string;
  invoiceId: number;
  clientId: number;
  issueDate: string;
  reason: string;
  items: LineItem[];
  gstMode: GstMode;
  gstRate: number;
  currency: BillingCurrency;
  fxToInr: number;
  placeOfSupply: string;
  createdBy: number | null;
  createdAt: string;
};
export type BillingSettings = z.infer<typeof billingSettingsInput>;
export type ForeignAccount = z.infer<typeof foreignAccountInput>;

// ---------------------------------------------------------------- dates

/** Indian financial year (April–March) of a YYYY-MM-DD date, e.g. "26-27". */
export function financialYear(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number);
  const start = month >= 4 ? year : year - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** FY quarter: Q1 = Apr–Jun … Q4 = Jan–Mar. */
export function fyQuarter(isoDate: string): { fy: string; quarter: 1 | 2 | 3 | 4 } {
  const month = Number(isoDate.slice(5, 7));
  const quarter = (month >= 4 ? Math.floor((month - 4) / 3) + 1 : 4) as 1 | 2 | 3 | 4;
  return { fy: financialYear(isoDate), quarter };
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (fromIso: string, toIso: string) =>
  Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);

const lastDayOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** "2026-12" → that month; "FY26-27-Q3" → Oct–Dec 2026; "FY26-27" → the whole year. Null when malformed. */
export function periodRange(period: string): { from: string; to: string } | null {
  const month = /^(\d{4})-(\d{2})$/.exec(period);
  if (month) {
    const [year, m] = [Number(month[1]), Number(month[2])];
    if (m < 1 || m > 12) return null;
    return { from: `${month[1]}-${month[2]}-01`, to: `${month[1]}-${month[2]}-${lastDayOfMonth(year, m)}` };
  }
  const fy = /^FY(\d{2})-(\d{2})(?:-Q([1-4]))?$/.exec(period);
  if (!fy || (Number(fy[1]) + 1) % 100 !== Number(fy[2])) return null;
  const start = 2000 + Number(fy[1]);
  if (!fy[3]) return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
  const q = Number(fy[3]);
  const startMonth = q === 4 ? 1 : 4 + (q - 1) * 3;
  const year = q === 4 ? start + 1 : start;
  const endMonth = startMonth + 2;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { from: `${year}-${pad(startMonth)}-01`, to: `${year}-${pad(endMonth)}-${lastDayOfMonth(year, endMonth)}` };
}

/** Days since the rates were updated; null when never set. */
export const fxAgeDays = (updatedAt: string, today: string) => (updatedAt ? daysBetween(updatedAt.slice(0, 10), today) : null);

// ---------------------------------------------------------------- GST head

export const isGstin = (value: string) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value);

/** The firm's own state: set explicitly, else the first two digits of its GSTIN. */
export const businessStateOf = (gstin: string, billing: Pick<BillingSettings, "businessStateCode">) =>
  billing.businessStateCode || (/^\d{2}/.test(gstin) ? gstin.slice(0, 2) : "");

export type GstContext = { registered: boolean; businessState: string; clientCountry: string; clientState: string };

/**
 * Unregistered → no GST. Foreign client → export under LUT. Same state → CGST+SGST, other state → IGST.
 * An unknown client state falls back to CGST+SGST; the form warns so the owner sets it.
 */
export function deriveGstMode({ registered, businessState, clientCountry, clientState }: GstContext): GstMode {
  if (!registered) return "none";
  if (clientCountry && clientCountry !== "IN") return "export_lut";
  if (!clientState || !businessState) return "cgst_sgst";
  return clientState === businessState ? "cgst_sgst" : "igst";
}

/** The GST place of supply: the client's state code, or 96 for a client outside India. */
export const placeOfSupply = ({ clientCountry, clientState }: Pick<GstContext, "clientCountry" | "clientState">) =>
  clientCountry && clientCountry !== "IN" ? FOREIGN_POS : clientState;

export type TaxCheck = {
  kind: Kind;
  currency: BillingCurrency;
  gstMode: GstMode;
  issueDate: string;
  gstin: string;
  lutArn: string;
  lutFy: string;
};

/** Why this currency and GST head cannot be saved, or null when they can. */
export function invoiceTaxError(check: TaxCheck): string | null {
  if (check.currency !== "INR" && check.gstMode !== "none" && check.gstMode !== "export_lut") {
    return "Foreign-currency documents go out as export under LUT or without GST. Bill IGST or CGST+SGST in INR.";
  }
  if (check.gstMode !== "none" && !check.gstin) return "Set your GSTIN in Settings before charging GST. Unregistered businesses may not charge it.";
  if (check.kind !== "invoice" || check.gstMode !== "export_lut") return null;
  if (!check.lutArn) return "Add your LUT ARN in Settings → Billing & GST before invoicing an export under LUT.";
  const fy = financialYear(check.issueDate);
  if (check.lutFy && check.lutFy !== fy) return `Your LUT on file is for FY ${check.lutFy}. File the LUT for FY ${fy} and update Settings → Billing & GST.`;
  return null;
}

// ---------------------------------------------------------------- state machine

const INVOICE_MOVES: Record<Status, readonly Status[]> = {
  Draft: ["Sent"],
  // Paid from Sent/Part-paid is the "mark paid" shortcut: it records a payment for the balance.
  Sent: ["Cancelled", "Paid"],
  "Part-paid": ["Paid"],
  Paid: [],
  Cancelled: [],
  Accepted: [],
  Declined: [],
};

const QUOTE_MOVES: Record<Status, readonly Status[]> = {
  Draft: ["Sent"],
  Sent: ["Accepted", "Declined", "Cancelled"],
  "Part-paid": [],
  Paid: [],
  Cancelled: [],
  Accepted: [],
  Declined: [],
};

/**
 * The legal status moves. Nothing goes back to Draft; Cancelled, Declined, Accepted and Paid are final
 * (a payment deletion recomputes the status, which is not a move). Cancel is blocked once payments exist.
 */
export function canTransition(kind: Kind, from: Status, to: Status, ctx: { hasPayments?: boolean } = {}): boolean {
  if (from === to) return true;
  const moves = (kind === "quote" ? QUOTE_MOVES : INVOICE_MOVES)[from] ?? [];
  if (!moves.includes(to)) return false;
  return !(kind === "invoice" && to === "Cancelled" && ctx.hasPayments);
}

export const legalMoves = (kind: Kind, from: Status, ctx: { hasPayments?: boolean } = {}): Status[] =>
  [...(kind === "quote" ? QUOTE_MOVES : INVOICE_MOVES)[from]].filter((to) => canTransition(kind, from, to, ctx));

// ---------------------------------------------------------------- balance and status

export type Balance = { total: number; paid: number; tds: number; credited: number; settled: number; balance: number };

export function invoiceBalance(invoice: Taxable, payments: ReadonlyArray<Pick<Payment, "amount" | "tds">>, creditNotes: readonly Taxable[] = []): Balance {
  const total = invoiceTotals(invoice).total;
  const paid = sum(payments, (p) => p.amount);
  const tds = sum(payments, (p) => p.tds);
  const credited = sum(creditNotes, (cn) => invoiceTotals(cn).total);
  const settled = round2(paid + tds + credited);
  return { total, paid, tds, credited, settled, balance: Math.max(0, round2(total - settled)) };
}

/**
 * Status after a payment or credit note changes. Draft and Cancelled never move here. Fully settled is
 * Paid, unless only credit notes settled it: then the invoice is cancelled by credit.
 */
export function deriveInvoiceStatus(current: Status, balance: Balance): Status {
  if (current === "Draft" || current === "Cancelled") return current;
  const collected = balance.paid + balance.tds;
  if (balance.balance <= 0.005) return collected > 0 || balance.credited === 0 ? "Paid" : "Cancelled";
  return collected + balance.credited > 0 ? "Part-paid" : "Sent";
}

/** A Sent quote past its "valid until" date reads as Expired; the stored status stays Sent. */
export function quoteStatus(quote: Pick<Invoice, "kind" | "status" | "dueDate">, today: string): Status | "Expired" {
  return quote.kind === "quote" && quote.status === "Sent" && quote.dueDate !== "" && quote.dueDate < today ? "Expired" : quote.status;
}

/** Credit can never exceed what is left uncredited on the invoice. */
export const creditableRemaining = (invoice: Taxable, creditNotes: readonly Taxable[]) =>
  Math.max(0, round2(invoiceTotals(invoice).total - sum(creditNotes, (cn) => invoiceTotals(cn).total)));

export const creditNoteNumberFormat = (prefix: string, fy: string, seq: number) => `${prefix}-CN/${fy}/${String(seq).padStart(3, "0")}`;

// ---------------------------------------------------------------- milestone invoice

export type MilestoneDraftInput = {
  project: { id: number; name: string; clientId: number; currency: BillingCurrency; dealId: number | null };
  milestone: { id: string; title: string; amountInr: number };
  client: { country: string; stateCode: string };
  gstin: string;
  paymentTermsDays: number;
  billing: Pick<BillingSettings, "businessStateCode" | "defaultSac">;
  issueDate: string;
};

/** A Draft invoice for one milestone: GST head derived, due date from payment terms, SAC from settings. */
export function milestoneInvoiceDraft(input: MilestoneDraftInput): InvoiceInput {
  const ctx = { clientCountry: input.client.country, clientState: input.client.stateCode };
  return {
    kind: "invoice",
    clientId: input.project.clientId,
    projectId: input.project.id,
    issueDate: input.issueDate,
    dueDate: addDays(input.issueDate, input.paymentTermsDays),
    items: [{ description: `${input.project.name} — ${input.milestone.title}`, qty: 1, rateInr: input.milestone.amountInr, sac: input.billing.defaultSac }],
    gstMode: deriveGstMode({ registered: Boolean(input.gstin), businessState: businessStateOf(input.gstin, input.billing), ...ctx }),
    gstRate: 18,
    status: "Draft",
    paidDate: "",
    notes: "",
    dealId: input.project.dealId,
    milestoneId: input.milestone.id,
    currency: input.project.currency,
    fxToInr: 1,
    placeOfSupply: placeOfSupply(ctx),
    cancelReason: "",
  };
}

// ---------------------------------------------------------------- TDS register

export type TdsRow = { date: string; clientId: number; clientName: string; tds: number; fxToInr: number; tdsCertificate: boolean };
export type TdsGroup = { fy: string; quarter: number; clientId: number; clientName: string; tdsInr: number; payments: number; certificatesPending: number };

/** TDS withheld, grouped by FY quarter and client, newest quarter first. */
export function tdsRegister(rows: readonly TdsRow[]): TdsGroup[] {
  const groups = new Map<string, TdsGroup>();
  for (const row of rows.filter((r) => r.tds > 0)) {
    const { fy, quarter } = fyQuarter(row.date);
    const key = `${fy}|${quarter}|${row.clientId}`;
    const prev = groups.get(key) ?? { fy, quarter, clientId: row.clientId, clientName: row.clientName, tdsInr: 0, payments: 0, certificatesPending: 0 };
    groups.set(key, {
      ...prev,
      tdsInr: round2(prev.tdsInr + row.tds * row.fxToInr),
      payments: prev.payments + 1,
      certificatesPending: prev.certificatesPending + (row.tdsCertificate ? 0 : 1),
    });
  }
  return Array.from(groups.values()).sort((a, b) => b.fy.localeCompare(a.fy) || b.quarter - a.quarter || a.clientName.localeCompare(b.clientName));
}

// ---------------------------------------------------------------- client statement

export type StatementInvoice = Pick<Invoice, "id" | "kind" | "number" | "issueDate" | "dueDate" | "status" | "currency"> & Taxable;
export type StatementPayment = Pick<Payment, "invoiceId" | "date" | "amount" | "tds" | "method" | "reference">;
export type StatementCredit = Pick<CreditNote, "invoiceId" | "number" | "issueDate"> & Taxable;
export type StatementLine = { date: string; kind: "invoice" | "payment" | "tds" | "credit"; ref: string; description: string; debit: number; credit: number; balance: number };
export type StatementSection = { currency: BillingCurrency; opening: number; lines: StatementLine[]; closing: number };

type Entry = Omit<StatementLine, "balance"> & { currency: BillingCurrency };
const ENTRY_ORDER = { invoice: 0, payment: 1, tds: 2, credit: 3 } as const;

/** Issued invoices only; payments and credit notes follow their invoice's currency. */
function statementEntries(invoices: readonly StatementInvoice[], payments: readonly StatementPayment[], credits: readonly StatementCredit[]): Entry[] {
  const issued = new Map(invoices.filter((i) => i.kind === "invoice" && i.status !== "Draft" && i.status !== "Cancelled").map((i) => [i.id, i]));
  const entries: Entry[] = Array.from(issued.values()).map((i) => ({ date: i.issueDate, kind: "invoice", ref: i.number, description: i.dueDate ? `Invoice, due ${i.dueDate}` : "Invoice", debit: invoiceTotals(i).total, credit: 0, currency: i.currency }));
  for (const p of payments) {
    const inv = issued.get(p.invoiceId);
    if (!inv) continue;
    const label = [p.method, p.reference].filter(Boolean).join(" ");
    if (p.amount > 0) entries.push({ date: p.date, kind: "payment", ref: inv.number, description: label ? `Payment (${label})` : "Payment", debit: 0, credit: p.amount, currency: inv.currency });
    if (p.tds > 0) entries.push({ date: p.date, kind: "tds", ref: inv.number, description: "TDS withheld", debit: 0, credit: p.tds, currency: inv.currency });
  }
  for (const cn of credits) {
    const inv = issued.get(cn.invoiceId);
    if (inv) entries.push({ date: cn.issueDate, kind: "credit", ref: cn.number, description: `Credit note against ${inv.number}`, debit: 0, credit: invoiceTotals(cn).total, currency: inv.currency });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || ENTRY_ORDER[a.kind] - ENTRY_ORDER[b.kind]);
}

/** Opening balance before `from`, dated lines with a running balance to `to`, one section per currency. */
export function statementLines(input: { invoices: readonly StatementInvoice[]; payments: readonly StatementPayment[]; creditNotes: readonly StatementCredit[]; from: string; to: string }): StatementSection[] {
  const entries = statementEntries(input.invoices, input.payments, input.creditNotes).filter((e) => !input.to || e.date <= input.to);
  const currencies = Array.from(new Set(entries.map((e) => e.currency))).sort();
  return currencies.map((currency) => {
    const mine = entries.filter((e) => e.currency === currency);
    const opening = sum(mine.filter((e) => input.from && e.date < input.from), (e) => e.debit - e.credit);
    let running = opening;
    const lines = mine
      .filter((e) => !input.from || e.date >= input.from)
      .map(({ currency: _c, ...e }) => {
        running = round2(running + e.debit - e.credit);
        return { ...e, balance: running };
      });
    return { currency, opening, lines, closing: running };
  });
}

// ---------------------------------------------------------------- receivables

export type OpenInvoice = Pick<Invoice, "dueDate" | "currency"> & { balance: number };
export type Receivable = { byCurrency: Array<{ currency: BillingCurrency; balance: number; overdue: number }>; oldestOverdueDays: number; pauseWork: boolean };

/** Balance and overdue per currency, the oldest overdue age, and whether work should pause. */
export function receivableSummary(open: readonly OpenInvoice[], today: string): Receivable {
  const currencies = Array.from(new Set(open.filter((o) => o.balance > 0).map((o) => o.currency))).sort();
  const overdue = open.filter((o) => o.balance > 0 && o.dueDate !== "" && o.dueDate < today);
  const oldestOverdueDays = overdue.reduce((max, o) => Math.max(max, daysBetween(o.dueDate, today)), 0);
  return {
    byCurrency: currencies.map((currency) => ({
      currency,
      balance: sum(open.filter((o) => o.currency === currency), (o) => o.balance),
      overdue: sum(overdue.filter((o) => o.currency === currency), (o) => o.balance),
    })),
    oldestOverdueDays,
    pauseWork: oldestOverdueDays > PAUSE_AFTER_DAYS,
  };
}

/** A client's statement: what the admin drawer, the print view and the portal show. */
export type Statement = {
  client: { id: number; name: string; company: string };
  from: string;
  to: string;
  sections: StatementSection[];
  receivable: Receivable;
  tds: { withheld: number; certificatesPending: number };
};

/** "••••1234" for audit snapshots of the foreign receiving account. */
export function maskForeignAccount(foreign: ForeignAccount, mask: (value: string) => string): ForeignAccount {
  return { ...foreign, account: mask(foreign.account), routing: mask(foreign.routing) };
}
