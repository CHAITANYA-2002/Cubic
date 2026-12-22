import type { Fx } from "../../shared/money";
import { invoiceTotals, type Invoice, type Project } from "../../shared/os";
import { addDays, deskDoc } from "../../shared/reports";
import type { D1Database } from "../db/d1";
import { loadDoc } from "../docs";
import { inrAt, num, rows, str } from "./data";

// The owner-cockpit tiles on the dashboard: work done but not billed, quotes out, MRR, renewals,
// the payment-details banner and backup age.

/** Audit actions that mean "where clients pay us" changed (M3 records billing.payment_details). */
export const PAYMENT_DETAIL_ACTIONS = ["settings.payment_details", "billing.payment_details"] as const;

/** Done milestones with no live invoice against them, valued in rupees at today's rate. */
export async function unbilledMilestones(db: D1Database, projects: Project[], fx: Fx): Promise<{ count: number; valueInr: number }> {
  const billed = new Set(
    (await rows(db, "SELECT project_id, milestone_id FROM invoices WHERE kind = 'invoice' AND milestone_id <> '' AND status <> 'Cancelled'")).map((r) => `${str(r.project_id)}:${str(r.milestone_id)}`),
  );
  const open = projects.flatMap((p) => p.milestones.filter((m) => m.status === "Done" && m.amountInr > 0 && !billed.has(`${p.id}:${m.id}`)).map((m) => inrAt(fx, p.currency, m.amountInr) ?? 0));
  return { count: open.length, valueInr: Math.round(open.reduce((a, b) => a + b, 0)) };
}

/** Sent quotes that have not expired, their value (ex-GST, rupees) and how many expire within 3 days. */
export function quotesOut(invoices: Invoice[], today: string, fx: Fx): { count: number; valueInr: number; expiring: number } {
  const live = invoices.filter((q) => q.kind === "quote" && q.status === "Sent" && (!q.dueDate || q.dueDate >= today));
  const value = live.reduce((total, q) => total + (inrAt(fx, q.currency, invoiceTotals(q).subtotal) ?? 0), 0);
  const soon = addDays(today, 3);
  return { count: live.length, valueInr: Math.round(value), expiring: live.filter((q) => q.dueDate && q.dueDate <= soon).length };
}

/** Monthly recurring revenue from active care plans, in rupees at today's rate. */
export async function mrrInr(db: D1Database, fx: Fx): Promise<number> {
  const plans = await rows(db, "SELECT currency, monthly_amount FROM care_plans WHERE status = 'Active'");
  return Math.round(plans.reduce((total, r) => total + (inrAt(fx, str(r.currency), num(r.monthly_amount)) ?? 0), 0));
}

/** Active renewals (client assets and the firm's own) due within 30 days, overdue ones included. */
export async function renewalsDue(db: D1Database, today: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM renewals WHERE status = 'Active' AND next_renewal <> '' AND next_renewal <= ?").bind(addDays(today, 30)).first<{ n: number }>();
  return num(row?.n);
}

/** Latest payment-details change in the last 14 days, or "". */
export async function paymentDetailsChangedAt(db: D1Database, now = Date.now()): Promise<string> {
  const since = new Date(now - 14 * 86_400_000).toISOString();
  const row = await db
    .prepare(`SELECT MAX(at) AS at FROM audit_log WHERE action IN (${PAYMENT_DETAIL_ACTIONS.map(() => "?").join(", ")}) AND at >= ?`)
    .bind(...PAYMENT_DETAIL_ACTIONS, since)
    .first<{ at: string | null }>();
  return row?.at ?? "";
}

export const lastBackupAt = async (db: D1Database) => (await loadDoc(db, "desk", deskDoc)).lastBackupAt;
