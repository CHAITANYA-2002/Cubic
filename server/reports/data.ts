import type { Fx } from "../../shared/money";
import type { LineItem } from "../../shared/os";
import type { CreditNoteRow, Goal, GoalMetric, PayrollPerson, PaymentRow, ReportDeal, ReportLead, StageHistoryRow } from "../../shared/reports";
import type { D1Database } from "../db/d1";
import { deals, expenses, invoices } from "../db/tables";
import { loadSettings } from "../os/settings";

// Raw reads for reports. Every module's tables are read directly in SQL (the schema is fixed by
// migration 0005); nothing here writes.

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => Number(v ?? 0) || 0;
const ref = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function rows(db: D1Database, sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await db.prepare(sql).bind(...params).all<Row>()).results ?? [];
}

export const loadDeals = async (db: D1Database): Promise<ReportDeal[]> => deals.all(db);
export const loadInvoices = (db: D1Database) => invoices.all(db);
export const loadExpenses = (db: D1Database) => expenses.all(db);

export async function loadHistory(db: D1Database): Promise<StageHistoryRow[]> {
  return (await rows(db, "SELECT deal_id, from_stage, to_stage, at FROM deal_stage_history")).map((r) => ({ dealId: num(r.deal_id), fromStage: str(r.from_stage), toStage: str(r.to_stage), at: str(r.at) }));
}

export async function loadLeads(db: D1Database): Promise<ReportLead[]> {
  return (await rows(db, "SELECT source, created_at FROM leads")).map((r) => ({ source: str(r.source), createdAt: str(r.created_at) }));
}

export async function loadPayments(db: D1Database): Promise<PaymentRow[]> {
  return (await rows(db, "SELECT id, invoice_id, client_id, date, amount, tds, inr_received, bank_charges_inr FROM payments")).map((r) => ({
    id: num(r.id),
    invoiceId: num(r.invoice_id),
    clientId: num(r.client_id),
    date: str(r.date),
    amount: num(r.amount),
    tds: num(r.tds),
    inrReceived: num(r.inr_received),
    bankChargesInr: num(r.bank_charges_inr),
  }));
}

const parseItems = (value: unknown): LineItem[] => {
  try {
    const parsed: unknown = JSON.parse(str(value) || "[]");
    return Array.isArray(parsed) ? (parsed as LineItem[]) : [];
  } catch {
    return [];
  }
};

export async function loadCreditNotes(db: D1Database): Promise<CreditNoteRow[]> {
  return (await rows(db, "SELECT * FROM credit_notes")).map((r) => ({
    id: num(r.id),
    invoiceId: num(r.invoice_id),
    clientId: num(r.client_id),
    issueDate: str(r.issue_date),
    items: parseItems(r.items),
    gstMode: str(r.gst_mode) as CreditNoteRow["gstMode"],
    gstRate: num(r.gst_rate),
    currency: str(r.currency) || "INR",
    fxToInr: num(r.fx_to_inr) || 1,
  }));
}

/** People on payroll by month. Someone marked Exited without an end date stops at their last update. */
export async function loadPeople(db: D1Database): Promise<PayrollPerson[]> {
  return (await rows(db, "SELECT monthly_pay_inr, start_date, end_date, status, updated_at FROM people")).map((r) => ({
    monthlyPayInr: num(r.monthly_pay_inr),
    startDate: str(r.start_date),
    endDate: str(r.end_date) || (str(r.status) === "Exited" ? str(r.updated_at).slice(0, 10) : ""),
  }));
}

export async function loadClientNames(db: D1Database): Promise<Map<number, string>> {
  return new Map((await rows(db, "SELECT id, name, company FROM clients")).map((r) => [num(r.id), str(r.company) || str(r.name)]));
}

export async function loadGoals(db: D1Database): Promise<Goal[]> {
  return (await rows(db, "SELECT period, metric, target FROM goals ORDER BY period, metric")).map((r) => ({ period: str(r.period), metric: str(r.metric) as GoalMetric, target: num(r.target) }));
}

export async function minutesLogged(db: D1Database, from: string, to: string): Promise<number> {
  const row = await db.prepare("SELECT COALESCE(SUM(minutes), 0) AS n FROM time_entries WHERE date >= ? AND date <= ?").bind(from, to).first<{ n: number }>();
  return num(row?.n);
}

export const gstRegistered = async (db: D1Database) => (await loadSettings(db)).gstin.trim() !== "";

/** Rupees for an amount in a stored currency at today's rate; null when the rate is not set. */
export function inrAt(fx: Fx, currency: string, amount: number): number | null {
  if (!currency || currency === "INR") return amount;
  const rate = fx[currency as keyof Omit<Fx, "updatedAt">];
  return typeof rate === "number" && rate > 0 ? Math.round(amount * rate * 100) / 100 : null;
}

export { num, ref, str };
