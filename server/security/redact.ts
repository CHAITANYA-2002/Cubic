import type { Client, Deal, Invoice, Project, Settings } from "../../shared/os";
import type { DashboardV3, ScoreRow } from "../../shared/reports";
import { can, type Role } from "../../shared/team";

// What each role may see in the two catch-all responses (/api/os/dashboard and /api/os/state).
// Delivery gets no deal or money fields; sales gets deals but no money fields.

const DEAL_METRICS = new Set<ScoreRow["metric"]>(["booked_inr", "close_rate_pct", "avg_deal_inr", "deals_won", "qualified_conversations", "referral_share_pct"]);
const MONEY_METRICS = new Set<ScoreRow["metric"]>(["collected_inr"]);

function withoutDeals(d: DashboardV3): DashboardV3 {
  return {
    ...d,
    openDeals: 0,
    pipelineValue: 0,
    weightedPipeline: 0,
    wonThisMonth: 0,
    wonValueThisMonth: 0,
    winRate: 0,
    overdueFollowUps: [],
    scorecard: d.scorecard.filter((row) => !DEAL_METRICS.has(row.metric)),
  };
}

function withoutMoney(d: DashboardV3): DashboardV3 {
  return {
    ...d,
    receivable: 0,
    overdueReceivable: 0,
    collectedThisMonth: 0,
    collectedExGstThisMonth: 0,
    expensesThisMonth: 0,
    payrollThisMonth: 0,
    profitThisMonth: 0,
    overdueInvoices: [],
    setupWarnings: [],
    upcomingMilestones: d.upcomingMilestones.map((entry) => ({ ...entry, milestone: { ...entry.milestone, amountInr: 0 } })),
    unbilledMilestones: { count: d.unbilledMilestones.count, valueInr: 0 },
    quotesOut: { count: 0, valueInr: 0, expiring: 0 },
    mrrInr: 0,
    scorecard: d.scorecard.filter((row) => !MONEY_METRICS.has(row.metric)),
  };
}

/** Cuts the dashboard to the role: no deal fields without "pipeline", no money without "invoices". */
export function redactDashboard(d: DashboardV3, role: Role): DashboardV3 {
  const deals = can(role, "pipeline") ? d : withoutDeals(d);
  const money = can(role, "invoices") ? deals : withoutMoney(deals);
  const settings = can(role, "settings") ? money : { ...money, paymentDetailsChangedAt: "", lastBackupAt: "" };
  return can(role, "care") || can(role, "compliance") ? settings : { ...settings, renewalsDue30: 0 };
}

export type StatePayload = { deals: Deal[]; clients: Client[]; projects: Project[]; invoices: Invoice[]; settings: Settings };

/** Without the invoices area, project budgets and milestone amounts become 0. */
export function redactState(s: StatePayload, role: Role): StatePayload {
  if (can(role, "invoices")) return s;
  return {
    ...s,
    deals: can(role, "pipeline") ? s.deals : [],
    invoices: [],
    projects: s.projects.map((project) => ({ ...project, budgetInr: 0, milestones: project.milestones.map((m) => ({ ...m, amountInr: 0 })) })),
  };
}
