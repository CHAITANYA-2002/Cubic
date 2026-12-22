import type { Context } from "hono";
import type { Dashboard, Deal, Invoice, Project, Settings } from "../../shared/os";
import { addDays, closeRate90, dashboardScorecard, monthMoney, type DashboardV3, type MonthMoney } from "../../shared/reports";
import { can } from "../../shared/team";
import type { D1Database } from "../db/d1";
import type { AppEnv } from "../env";
import { loadFx } from "../fx";
import { lastBackupAt, mrrInr, paymentDetailsChangedAt, quotesOut, renewalsDue, unbilledMilestones } from "./cockpit";
import { loadCreditNotes, loadExpenses, loadGoals, loadHistory, loadPayments, loadPeople, minutesLogged } from "./data";

// Extends the base dashboard into DashboardV3: honest money (payments, ex-GST, after payroll),
// trailing-90 win rate, the scorecard row and the cockpit tiles. The route redacts by role after.

export type DashboardData = { deals: Deal[]; projects: Project[]; invoices: Invoice[]; settings: Settings };

const NO_MONEY: MonthMoney = { collectedInr: 0, collectedExGstInr: 0, expensesInr: 0, payrollInr: 0, profitInr: 0, receivableInr: 0, overdueReceivableInr: 0 };

async function monthFigures(db: D1Database, data: DashboardData, today: string): Promise<MonthMoney> {
  const [payments, creditNotes, expenses, people] = await Promise.all([loadPayments(db), loadCreditNotes(db), loadExpenses(db), loadPeople(db)]);
  return monthMoney({ month: today.slice(0, 7), today, invoices: data.invoices, payments, creditNotes, expenses, people, registered: data.settings.gstin.trim() !== "" });
}

export async function extendDashboard(c: Context<AppEnv>, base: Dashboard, data: DashboardData, today: string): Promise<DashboardV3> {
  const db = c.env.DB;
  const role = c.get("user").role;
  const money = can(role, "invoices");
  const fx = await loadFx(db);
  const [history, goals, minutes, figures, unbilled, mrr, renewals, paymentAt, backupAt] = await Promise.all([
    can(role, "pipeline") ? loadHistory(db) : Promise.resolve([]),
    loadGoals(db),
    minutesLogged(db, addDays(today, -27), today),
    money ? monthFigures(db, data, today) : Promise.resolve(NO_MONEY),
    can(role, "projects") || money ? unbilledMilestones(db, data.projects, fx) : Promise.resolve({ count: 0, valueInr: 0 }),
    money ? mrrInr(db, fx) : Promise.resolve(0),
    can(role, "care") || can(role, "compliance") ? renewalsDue(db, today) : Promise.resolve(0),
    can(role, "settings") ? paymentDetailsChangedAt(db) : Promise.resolve(""),
    can(role, "settings") ? lastBackupAt(db) : Promise.resolve(""),
  ]);
  return {
    ...base,
    receivable: figures.receivableInr,
    overdueReceivable: figures.overdueReceivableInr,
    collectedThisMonth: figures.collectedInr,
    collectedExGstThisMonth: figures.collectedExGstInr,
    expensesThisMonth: figures.expensesInr,
    payrollThisMonth: figures.payrollInr,
    profitThisMonth: figures.profitInr,
    winRate: closeRate90(data.deals, today) ?? 0,
    scorecard: dashboardScorecard({ deals: data.deals, history, leads: [], collectedExGstInr: 0, minutesLogged: minutes, goals }, today),
    unbilledMilestones: unbilled,
    quotesOut: money ? quotesOut(data.invoices, today, fx) : { count: 0, valueInr: 0, expiring: 0 },
    mrrInr: mrr,
    renewalsDue30: renewals,
    paymentDetailsChangedAt: paymentAt,
    lastBackupAt: backupAt,
  };
}
