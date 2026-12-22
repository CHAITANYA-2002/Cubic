import { Hono } from "hono";
import { z } from "zod";
import type { Fx } from "../../shared/money";
import { invoiceTotals, todayIso, type Invoice } from "../../shared/os";
import {
  addDays,
  ageing,
  avgDaysLate,
  buildPnl,
  cashDoc,
  expenseCost,
  forecastCash,
  FY_PATTERN,
  fyBounds,
  fyOf,
  invoiceOpenBalance,
  isOpenInvoice,
  revenueByClient,
  trailingMonthlyAverage,
  type CashEvent,
  type CashflowReport,
  type CreditNoteRow,
  type ForecastInput,
  type PaymentRow,
  type PnlReport,
  type ReceivablesReport,
} from "../../shared/reports";
import type { D1Database } from "../db/d1";
import { projects as projectTable } from "../db/tables";
import { loadDoc, saveDoc } from "../docs";
import type { AppEnv } from "../env";
import { loadFx } from "../fx";
import { readJson } from "../http";
import { audit } from "../security/audit";
import { loadSettings } from "../os/settings";
import { gstRegistered, inrAt, loadClientNames, loadCreditNotes, loadDeals, loadExpenses, loadInvoices, loadPayments, loadPeople, num, rows, str } from "./data";

// P&L, receivables ageing and the 13-week cash forecast. Guarded by the "reports" area.

export const moneyReportRoutes = new Hono<AppEnv>();

const fyQuery = (value: string | undefined) => z.string().regex(FY_PATTERN, "Use fy=26-27").parse(value || fyOf(todayIso()));

moneyReportRoutes.get("/api/os/reports/pnl", async (c) => {
  const db = c.env.DB;
  const fy = fyQuery(c.req.query("fy"));
  const [invoices, payments, creditNotes, expenses, people, registered] = await Promise.all([loadInvoices(db), loadPayments(db), loadCreditNotes(db), loadExpenses(db), loadPeople(db), gstRegistered(db)]);
  const report: PnlReport = { ...buildPnl({ fy, invoices, payments, creditNotes, expenses, people, registered }), registered };
  return c.json(report);
});

moneyReportRoutes.get("/api/os/reports/receivables", async (c) => {
  const db = c.env.DB;
  const fy = fyQuery(c.req.query("fy"));
  const today = todayIso();
  const [invoices, payments, creditNotes, names] = await Promise.all([loadInvoices(db), loadPayments(db), loadCreditNotes(db), loadClientNames(db)]);
  const bounds = fyBounds(fy);
  const report: ReceivablesReport = { today, fy, ageing: ageing(invoices, payments, creditNotes, names, today), revenueByClient: revenueByClient(invoices, creditNotes, names, bounds.from, bounds.to) };
  return c.json(report);
});

moneyReportRoutes.get("/api/os/reports/cash-balance", async (c) => c.json(await loadDoc(c.env.DB, "cash", cashDoc)));

moneyReportRoutes.put("/api/os/reports/cash-balance", async (c) => {
  const db = c.env.DB;
  const input = cashDoc.parse(await readJson(c));
  const next = { ...input, asOf: input.asOf || todayIso() };
  const before = await loadDoc(db, "cash", cashDoc);
  await saveDoc(db, "cash", next);
  await (await audit(c, { action: "cash.update", entity: "cash", before, after: next })).run();
  return c.json(next);
});

// ---------------------------------------------------------------- forecast inputs

type Missing = Set<string>;
const inr = (fx: Fx, missing: Missing, currency: string, amount: number) => {
  const value = inrAt(fx, currency, amount);
  if (value === null) missing.add(currency);
  return value ?? 0;
};

function openInvoiceFlows(invoices: Invoice[], payments: PaymentRow[], credits: CreditNoteRow[]) {
  return invoices.filter(isOpenInvoice).map((inv) => {
    const balance = invoiceOpenBalance(inv, payments, credits);
    const totals = invoiceTotals(inv);
    const rate = inv.fxToInr > 0 ? inv.fxToInr : 1;
    return {
      clientId: inv.clientId,
      dueDate: inv.dueDate,
      issueDate: inv.issueDate,
      balanceInr: Math.round(balance * rate * 100) / 100,
      gstInr: totals.total > 0 ? Math.round(((balance * totals.tax) / totals.total) * rate * 100) / 100 : 0,
      label: inv.number || `Draft #${inv.id}`,
    };
  });
}

function lateDaysOf(invoices: Invoice[], payments: PaymentRow[]) {
  const last = new Map<number, string>();
  payments.forEach((p) => last.set(p.invoiceId, p.date > (last.get(p.invoiceId) ?? "") ? p.date : (last.get(p.invoiceId) ?? "")));
  return avgDaysLate(invoices.filter((inv) => inv.kind === "invoice" && inv.status === "Paid").map((inv) => ({ clientId: inv.clientId, dueDate: inv.dueDate, lastPaymentDate: last.get(inv.id) ?? "" })));
}

/**
 * Milestones with no issued invoice, expected one payment term after their due date. A Draft is not in
 * the open-invoice flows yet, so its milestone stays here until it is issued.
 */
async function milestoneFlows(db: D1Database, fx: Fx, missing: Missing, today: string, termsDays: number): Promise<CashEvent[]> {
  const [list, billed] = await Promise.all([
    projectTable.all(db, "status IN ('Planning', 'Active', 'Review', 'On hold')"),
    rows(db, "SELECT project_id, milestone_id FROM invoices WHERE kind = 'invoice' AND milestone_id <> '' AND status NOT IN ('Draft', 'Cancelled')"),
  ]);
  const invoiced = new Set(billed.map((r) => `${str(r.project_id)}:${str(r.milestone_id)}`));
  return list.flatMap((p) =>
    p.milestones
      .filter((m) => m.amountInr > 0 && !invoiced.has(`${p.id}:${m.id}`))
      .map((m) => ({ date: addDays(m.dueDate || p.dueDate || today, termsDays), amount: inr(fx, missing, p.currency, m.amountInr), label: `Milestone: ${m.title} (${p.name})` })),
  );
}

async function recurringFlows(db: D1Database, invoices: Invoice[]) {
  const rules = await rows(db, "SELECT invoice_id, day_of_month FROM recurring_invoices WHERE active = 1");
  const byId = new Map(invoices.map((inv) => [inv.id, inv]));
  const flows = rules.flatMap((r) => {
    const template = byId.get(num(r.invoice_id));
    return template ? [{ dayOfMonth: num(r.day_of_month), amountInr: invoiceTotals(template).total * (template.fxToInr || 1), label: `Recurring: ${template.number || "invoice"}` }] : [];
  });
  return { flows, templateIds: new Set(rules.map((r) => num(r.invoice_id))) };
}

async function carePlanFlows(db: D1Database, fx: Fx, missing: Missing, recurringIds: Set<number>) {
  const plans = await rows(db, "SELECT tier, currency, monthly_amount, start_date, recurring_invoice_id FROM care_plans WHERE status = 'Active'");
  // A plan billed through a recurring invoice is already counted there.
  return plans
    .filter((p) => !(p.recurring_invoice_id !== null && recurringIds.has(num(p.recurring_invoice_id))))
    .map((p) => ({ startDate: str(p.start_date), monthlyInr: inr(fx, missing, str(p.currency), num(p.monthly_amount)), label: `Care plan: ${str(p.tier)}` }));
}

/** Renewals CubicTech pays for: its own subscriptions and client assets it is billed for. */
async function subscriptionFlows(db: D1Database, fx: Fx, missing: Missing) {
  const subs = await rows(db, "SELECT name, currency, amount, cycle, next_renewal FROM renewals WHERE status = 'Active' AND billed_to <> 'Client' AND next_renewal <> ''");
  return subs.map((s) => ({ nextRenewal: str(s.next_renewal), amountInr: inr(fx, missing, str(s.currency), num(s.amount)), cycle: str(s.cycle), label: `Renewal: ${str(s.name)}` }));
}

const SUBSCRIPTION_CATEGORIES = new Set(["Software & tools", "Hosting & domains"]);

async function pipelineFlows(db: D1Database, today: string): Promise<CashEvent[]> {
  const deals = await loadDeals(db);
  return deals
    .filter((d) => d.stage !== "Won" && d.stage !== "Lost" && d.valueInr > 0)
    .map((d) => ({ date: d.nextActionDate || addDays(today, 28), amount: Math.round((d.valueInr * d.probability) / 100), label: `Pipeline (weighted): ${d.title}` }));
}

const forecastQuery = z.object({ weeks: z.coerce.number().int().min(4).max(26).default(13), pipeline: z.enum(["0", "1"]).default("0") });

moneyReportRoutes.get("/api/os/reports/cashflow", async (c) => {
  const db = c.env.DB;
  const query = forecastQuery.parse(c.req.query());
  const today = todayIso();
  const missing: Missing = new Set();
  const [fx, cash, settings, invoices, payments, credits, people, expenses] = await Promise.all([
    loadFx(db), loadDoc(db, "cash", cashDoc), loadSettings(db), loadInvoices(db), loadPayments(db), loadCreditNotes(db), loadPeople(db), loadExpenses(db),
  ]);
  const registered = settings.gstin.trim() !== "";
  const recurring = await recurringFlows(db, invoices);
  const [milestones, carePlans, subscriptions, pipeline] = await Promise.all([
    milestoneFlows(db, fx, missing, today, settings.paymentTermsDays),
    carePlanFlows(db, fx, missing, recurring.templateIds),
    subscriptionFlows(db, fx, missing),
    query.pipeline === "1" ? pipelineFlows(db, today) : Promise.resolve([]),
  ]);
  const other = expenses.filter((e) => !(subscriptions.length > 0 && SUBSCRIPTION_CATEGORIES.has(e.category))).map((e) => ({ date: e.date, amount: expenseCost(e, registered) }));
  const input: ForecastInput = {
    today,
    weeks: query.weeks,
    balance: cash.balance,
    openInvoices: openInvoiceFlows(invoices, payments, credits),
    lateDays: lateDaysOf(invoices, payments),
    milestones,
    carePlans,
    recurring: recurring.flows,
    people,
    subscriptions,
    otherExpensesMonthlyInr: trailingMonthlyAverage(other, today),
    gstRegistered: registered,
    pipeline,
  };
  const report: CashflowReport = { ...forecastCash(input), balance: cash.balance, asOf: cash.asOf, pipelineIncluded: query.pipeline === "1", gstRegistered: registered, missingFx: Array.from(missing) };
  return c.json(report);
});
