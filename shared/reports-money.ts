import type { Expense } from "./crm";
import { invoiceTotals, type Invoice, type LineItem } from "./os";
import { daysBetween, fyBounds, inRange, monthEnd } from "./reports-dates";

// Money maths for the dashboard and the Reports tab. Amounts on an invoice, payment or credit note
// are in that record's own currency; `fxToInr` (snapshot at issue) turns them into rupees.

export type PaymentRow = { id: number; invoiceId: number; clientId: number; date: string; amount: number; tds: number; inrReceived: number; bankChargesInr: number };
export type CreditNoteRow = {
  id: number;
  invoiceId: number;
  clientId: number;
  issueDate: string;
  items: LineItem[];
  gstMode: Invoice["gstMode"];
  gstRate: number;
  currency: string;
  fxToInr: number;
};
export type PayrollPerson = { monthlyPayInr: number; startDate: string; endDate: string };
export type MoneyInvoice = Pick<Invoice, "id" | "clientId" | "kind" | "status" | "issueDate" | "dueDate" | "items" | "gstMode" | "gstRate" | "currency" | "fxToInr">;

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => round2(values.reduce((total, value) => total + value, 0));
const fx = (rate: number) => (rate > 0 ? rate : 1);

/** Issued and still owed: Sent or Part-paid invoices (never quotes, drafts or cancelled ones). */
export const isOpenInvoice = (inv: Pick<Invoice, "kind" | "status">) => inv.kind === "invoice" && (inv.status === "Sent" || inv.status === "Part-paid");

/** Issued and not cancelled: an invoice that is not Draft or Cancelled. */
export const isBilledInvoice = (inv: Pick<Invoice, "kind" | "status">) => inv.kind === "invoice" && inv.status !== "Draft" && inv.status !== "Cancelled";

/** Invoice ids that carry at least one credit note. */
export const creditedInvoiceIds = (credits: ReadonlyArray<Pick<CreditNoteRow, "invoiceId">>): ReadonlySet<number> => new Set(credits.map((n) => n.invoiceId));

/**
 * Billed for the books. An invoice cancelled by credit (status Cancelled with a credit note against it)
 * was issued and stays in: its credit note is what reverses it, so the pair nets to zero.
 */
export const isBooksInvoice = (inv: Pick<Invoice, "id" | "kind" | "status">, credited: ReadonlySet<number>) =>
  isBilledInvoice(inv) || (inv.kind === "invoice" && inv.status === "Cancelled" && credited.has(inv.id));

export const creditNoteTotals = (note: Pick<CreditNoteRow, "items" | "gstMode" | "gstRate">) => invoiceTotals(note);

/** What the client still owes, in the invoice currency: total − (received + TDS) − credit notes. */
export function invoiceOpenBalance(inv: MoneyInvoice, payments: PaymentRow[], credits: CreditNoteRow[]): number {
  const paid = sum(payments.filter((p) => p.invoiceId === inv.id).map((p) => p.amount + p.tds));
  const credited = sum(credits.filter((n) => n.invoiceId === inv.id).map((n) => creditNoteTotals(n).total));
  return Math.max(0, round2(invoiceTotals(inv).total - paid - credited));
}

/** Rupees actually received for a payment (foreign: the bank's INR credit, else the snapshot rate). */
export function cashInInr(payment: PaymentRow, inv: MoneyInvoice | undefined): number {
  if (!inv || inv.currency === "INR") return payment.amount;
  return payment.inrReceived > 0 ? payment.inrReceived : round2(payment.amount * fx(inv.fxToInr));
}

/** Income without GST: INR = (amount + TDS) × subtotal / total; foreign = INR received (no GST on exports). */
export function collectedExGst(payment: PaymentRow, inv: MoneyInvoice | undefined): number {
  if (!inv) return payment.amount + payment.tds;
  if (inv.currency !== "INR") return cashInInr(payment, inv);
  const totals = invoiceTotals(inv);
  const ratio = totals.total > 0 ? totals.subtotal / totals.total : 1;
  return round2((payment.amount + payment.tds) * ratio);
}

/** The GST share of a payment, in rupees (INR invoices only; exports carry none). */
export function gstCollected(payment: PaymentRow, inv: MoneyInvoice | undefined): number {
  if (!inv || inv.currency !== "INR") return 0;
  const totals = invoiceTotals(inv);
  return totals.total > 0 ? round2(((payment.amount + payment.tds) * totals.tax) / totals.total) : 0;
}

export const tdsInInr = (payment: PaymentRow, inv: MoneyInvoice | undefined) => round2(payment.tds * (inv && inv.currency !== "INR" ? fx(inv.fxToInr) : 1));

/** Payroll for one "YYYY-MM": everyone whose start ≤ month end and whose end is blank or ≥ month start. */
export function payrollForMonth(people: PayrollPerson[], month: string): number {
  const first = `${month}-01`;
  const last = monthEnd(first);
  return sum(people.filter((p) => (!p.startDate || p.startDate <= last) && (!p.endDate || p.endDate >= first)).map((p) => p.monthlyPayInr));
}

/** What an expense really costs: GST is recoverable only when registered and the bill is ITC-eligible. */
export const expenseCost = (expense: Pick<Expense, "amountInr" | "gstInr" | "itcEligible">, registered: boolean) =>
  expense.amountInr + (registered && expense.itcEligible ? 0 : expense.gstInr);

/** Contractors, or anything booked against a project, is a direct cost; the rest is overhead. */
export const isDirectCost = (expense: Pick<Expense, "category" | "projectId">) => expense.category === "Contractors" || expense.projectId !== null;

// ---------------------------------------------------------------- P&L

export type PnlMonth = {
  month: string;
  billedTaxable: number;
  billedGst: number;
  collectedExGst: number;
  gstCollected: number;
  tdsWithheld: number;
  directCosts: number;
  overheads: Record<string, number>;
  overheadsTotal: number;
  payroll: number;
  net: number;
  marginPct: number | null;
};
export type Pnl = { fy: string; months: PnlMonth[]; total: PnlMonth; categories: string[] };
export type PnlInput = {
  fy: string;
  invoices: MoneyInvoice[];
  payments: PaymentRow[];
  creditNotes: CreditNoteRow[];
  expenses: Array<Pick<Expense, "date" | "category" | "amountInr" | "gstInr" | "itcEligible" | "projectId">>;
  people: PayrollPerson[];
  registered: boolean;
};

const inMonth = (date: string, month: string) => date.slice(0, 7) === month;

function billedFor(input: PnlInput, month: string) {
  const credited = creditedInvoiceIds(input.creditNotes);
  const issued = input.invoices.filter((inv) => isBooksInvoice(inv, credited) && inMonth(inv.issueDate, month));
  const notes = input.creditNotes.filter((note) => inMonth(note.issueDate, month));
  const taxable = sum(issued.map((inv) => invoiceTotals(inv).subtotal * fx(inv.fxToInr))) - sum(notes.map((n) => creditNoteTotals(n).subtotal * fx(n.fxToInr)));
  const gst = sum(issued.map((inv) => invoiceTotals(inv).tax * fx(inv.fxToInr))) - sum(notes.map((n) => creditNoteTotals(n).tax * fx(n.fxToInr)));
  return { billedTaxable: round2(taxable), billedGst: round2(gst) };
}

function collectedFor(input: PnlInput, month: string, byId: Map<number, MoneyInvoice>) {
  const paid = input.payments.filter((p) => inMonth(p.date, month));
  return {
    collectedExGst: sum(paid.map((p) => collectedExGst(p, byId.get(p.invoiceId)))),
    gstCollected: sum(paid.map((p) => gstCollected(p, byId.get(p.invoiceId)))),
    tdsWithheld: sum(paid.map((p) => tdsInInr(p, byId.get(p.invoiceId)))),
  };
}

function costsFor(input: PnlInput, month: string) {
  const spent = input.expenses.filter((e) => inMonth(e.date, month));
  const overheads: Record<string, number> = {};
  spent.filter((e) => !isDirectCost(e)).forEach((e) => {
    overheads[e.category] = round2((overheads[e.category] ?? 0) + expenseCost(e, input.registered));
  });
  return {
    directCosts: sum(spent.filter(isDirectCost).map((e) => expenseCost(e, input.registered))),
    overheads,
    overheadsTotal: sum(Object.values(overheads)),
    payroll: payrollForMonth(input.people, month),
  };
}

const withNet = (row: Omit<PnlMonth, "net" | "marginPct">): PnlMonth => {
  const net = round2(row.collectedExGst - row.directCosts - row.overheadsTotal - row.payroll);
  return { ...row, net, marginPct: row.collectedExGst > 0 ? Math.round((net / row.collectedExGst) * 1000) / 10 : null };
};

function totalRow(months: PnlMonth[]): PnlMonth {
  const add = (key: "billedTaxable" | "billedGst" | "collectedExGst" | "gstCollected" | "tdsWithheld" | "directCosts" | "overheadsTotal" | "payroll") => sum(months.map((m) => m[key]));
  const overheads: Record<string, number> = {};
  months.forEach((m) => Object.entries(m.overheads).forEach(([k, v]) => (overheads[k] = round2((overheads[k] ?? 0) + v))));
  return withNet({
    month: "total",
    billedTaxable: add("billedTaxable"),
    billedGst: add("billedGst"),
    collectedExGst: add("collectedExGst"),
    gstCollected: add("gstCollected"),
    tdsWithheld: add("tdsWithheld"),
    directCosts: add("directCosts"),
    overheads,
    overheadsTotal: add("overheadsTotal"),
    payroll: add("payroll"),
  });
}

/** FY profit and loss, one column per month: billed on accrual, collected on cash, both without GST. */
export function buildPnl(input: PnlInput): Pnl {
  const byId = new Map(input.invoices.map((inv) => [inv.id, inv]));
  const months = fyBounds(input.fy).months.map((month) => withNet({ month, ...billedFor(input, month), ...collectedFor(input, month, byId), ...costsFor(input, month) }));
  const categories = Array.from(new Set(months.flatMap((m) => Object.keys(m.overheads)))).sort();
  return { fy: input.fy, months, total: totalRow(months), categories };
}

// ---------------------------------------------------------------- receivables ageing

export const AGE_BUCKETS = ["notDue", "d0_15", "d16_30", "d31_60", "d60p"] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];
export const AGE_LABELS: Record<AgeBucket, string> = { notDue: "Not due", d0_15: "0–15", d16_30: "16–30", d31_60: "31–60", d60p: "60+" };

/** Days past due → bucket. Due today is 0 (0–15); a future due date is "not due". */
export function ageBucket(daysOverdue: number): AgeBucket {
  if (daysOverdue < 0) return "notDue";
  if (daysOverdue <= 15) return "d0_15";
  if (daysOverdue <= 30) return "d16_30";
  if (daysOverdue <= 60) return "d31_60";
  return "d60p";
}

export type AgeingRow = { clientId: number; clientName: string } & Record<AgeBucket, number> & { total: number; invoices: number };
export type Ageing = { rows: AgeingRow[]; totals: Record<AgeBucket, number> & { total: number } };

const emptyBuckets = (): Record<AgeBucket, number> => ({ notDue: 0, d0_15: 0, d16_30: 0, d31_60: 0, d60p: 0 });

/** Open balances in rupees by client and age. An invoice with no due date counts from its issue date. */
export function ageing(invoices: MoneyInvoice[], payments: PaymentRow[], credits: CreditNoteRow[], clientNames: Map<number, string>, today: string): Ageing {
  const rows = new Map<number, AgeingRow>();
  invoices.filter(isOpenInvoice).forEach((inv) => {
    const balance = round2(invoiceOpenBalance(inv, payments, credits) * fx(inv.fxToInr));
    if (balance <= 0) return;
    const bucket = ageBucket(daysBetween(inv.dueDate || inv.issueDate, today));
    const row = rows.get(inv.clientId) ?? { clientId: inv.clientId, clientName: clientNames.get(inv.clientId) ?? `Client #${inv.clientId}`, ...emptyBuckets(), total: 0, invoices: 0 };
    rows.set(inv.clientId, { ...row, [bucket]: round2(row[bucket] + balance), total: round2(row.total + balance), invoices: row.invoices + 1 });
  });
  const list = Array.from(rows.values()).sort((a, b) => b.total - a.total);
  const totals = { ...emptyBuckets(), total: sum(list.map((r) => r.total)) };
  AGE_BUCKETS.forEach((bucket) => (totals[bucket] = sum(list.map((r) => r[bucket]))));
  return { rows: list, totals };
}

/** Rupees billed (taxable, net of credit notes) per client in a date range, largest first. */
export function revenueByClient(invoices: MoneyInvoice[], credits: CreditNoteRow[], clientNames: Map<number, string>, from: string, to: string) {
  const totals = new Map<number, number>();
  const credited = creditedInvoiceIds(credits);
  invoices.filter((inv) => isBooksInvoice(inv, credited) && inRange(inv.issueDate, from, to)).forEach((inv) => {
    totals.set(inv.clientId, (totals.get(inv.clientId) ?? 0) + invoiceTotals(inv).subtotal * fx(inv.fxToInr));
  });
  credits.filter((n) => inRange(n.issueDate, from, to)).forEach((n) => {
    totals.set(n.clientId, (totals.get(n.clientId) ?? 0) - creditNoteTotals(n).subtotal * fx(n.fxToInr));
  });
  return Array.from(totals.entries())
    .map(([clientId, value]) => ({ clientId, clientName: clientNames.get(clientId) ?? `Client #${clientId}`, valueInr: round2(value) }))
    .sort((a, b) => b.valueInr - a.valueInr);
}

// ---------------------------------------------------------------- dashboard money

export type MonthMoney = {
  collectedInr: number;
  collectedExGstInr: number;
  expensesInr: number;
  payrollInr: number;
  profitInr: number;
  receivableInr: number;
  overdueReceivableInr: number;
};

/** This month's cash, costs and profit (ex-GST, after payroll) plus what is owed today. */
export function monthMoney(input: Omit<PnlInput, "fy"> & { month: string; today: string }): MonthMoney {
  const byId = new Map(input.invoices.map((inv) => [inv.id, inv]));
  const paid = input.payments.filter((p) => inMonth(p.date, input.month));
  const collectedExGstInr = sum(paid.map((p) => collectedExGst(p, byId.get(p.invoiceId))));
  const expensesInr = sum(input.expenses.filter((e) => inMonth(e.date, input.month)).map((e) => expenseCost(e, input.registered)));
  const payrollInr = payrollForMonth(input.people, input.month);
  const open = input.invoices.filter(isOpenInvoice).map((inv) => ({ inv, inr: round2(invoiceOpenBalance(inv, input.payments, input.creditNotes) * fx(inv.fxToInr)) }));
  return {
    collectedInr: sum(paid.map((p) => cashInInr(p, byId.get(p.invoiceId)))),
    collectedExGstInr,
    expensesInr,
    payrollInr,
    profitInr: round2(collectedExGstInr - expensesInr - payrollInr),
    receivableInr: sum(open.map((o) => o.inr)),
    overdueReceivableInr: sum(open.filter((o) => o.inv.dueDate !== "" && o.inv.dueDate < input.today).map((o) => o.inr)),
  };
}
