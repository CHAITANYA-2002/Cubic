import { z } from "zod";
import { DEAL_STAGES, type Dashboard, type Deal } from "./os";
import type { CashForecast } from "./reports-cash";
import { addDays, daysBetween, fyOf, inRange, monthEnd, PERIOD_PATTERN, periodBounds, quarterOf, weekStart, weeksIn } from "./reports-dates";
import type { Ageing, Pnl } from "./reports-money";

export * from "./reports-dates";
export * from "./reports-money";
export * from "./reports-cash";

// Reports, scorecard and the owner's dashboard: pure functions over rows the server loads.

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

// ---------------------------------------------------------------- goals

export const GOAL_METRICS = [
  "booked_inr",
  "collected_inr",
  "new_leads",
  "qualified_conversations",
  "deals_won",
  "close_rate_pct",
  "avg_deal_inr",
  "available_build_hours_week",
  "referral_share_pct",
] as const;
export type GoalMetric = (typeof GOAL_METRICS)[number];
export type MetricUnit = "inr" | "count" | "pct" | "hours";

export const METRIC_INFO: Record<GoalMetric, { label: string; unit: MetricUnit }> = {
  booked_inr: { label: "Booked (won deals)", unit: "inr" },
  collected_inr: { label: "Collected (ex-GST)", unit: "inr" },
  new_leads: { label: "New leads", unit: "count" },
  qualified_conversations: { label: "Qualified conversations", unit: "count" },
  deals_won: { label: "Deals won", unit: "count" },
  close_rate_pct: { label: "Close rate", unit: "pct" },
  avg_deal_inr: { label: "Average deal", unit: "inr" },
  available_build_hours_week: { label: "Build hours per week", unit: "hours" },
  referral_share_pct: { label: "Referral share of wins", unit: "pct" },
};

/** Default when no `available_build_hours_week` goal is set. */
export const DEFAULT_BUILD_HOURS_WEEK = 30;
export const REFERRAL_TARGET_PCT = 50;
export const STALE_STAGE_DAYS = 14;

export const goalPeriod = z.string().trim().regex(PERIOD_PATTERN, "Use YYYY-MM, FY26-27 or FY26-27-Q1");
export const goalsInput = z.object({
  period: goalPeriod,
  goals: z.array(z.object({ metric: z.enum(GOAL_METRICS), target: z.coerce.number().min(0).max(10_000_000_000) })).max(GOAL_METRICS.length),
});
export type Goal = { period: string; metric: GoalMetric; target: number };

/** The first goal found for a metric, trying periods in order (e.g. month, then quarter, then FY). */
export function goalFor(goals: Goal[], metric: GoalMetric, periods: string[]): number | null {
  for (const period of periods) {
    const goal = goals.find((g) => g.metric === metric && g.period === period);
    if (goal) return goal.target;
  }
  return null;
}

export type ScoreRow = { metric: GoalMetric | "utilisation_pct"; label: string; unit: MetricUnit; actual: number | null; target: number | null; progress: number | null };

/** Progress is actual ÷ target, unclamped (the UI caps the bar); null without both numbers. */
export function scoreRow(metric: ScoreRow["metric"], label: string, unit: MetricUnit, actual: number | null, target: number | null): ScoreRow {
  const progress = actual !== null && target !== null && target > 0 ? Math.round((actual / target) * 1000) / 1000 : null;
  return { metric, label, unit, actual, target, progress };
}

// ---------------------------------------------------------------- deals

export type ReportDeal = Pick<Deal, "id" | "title" | "stage" | "source" | "service" | "valueInr" | "probability" | "createdAt" | "wonAt" | "lostAt" | "stageChangedAt" | "lostReasonCode" | "lostReason" | "leadId" | "referredByClientId" | "assignedTo" | "nextActionDate">;
export type StageHistoryRow = { dealId: number; fromStage: string; toStage: string; at: string };
export type ReportLead = { source: string; createdAt: string };

const FUNNEL_ORDER = DEAL_STAGES.filter((stage) => stage !== "Lost");
const stageIndex = (stage: string) => FUNNEL_ORDER.indexOf(stage as (typeof FUNNEL_ORDER)[number]);

const wonIn = (deals: ReportDeal[], from: string, to: string) => deals.filter((d) => d.stage === "Won" && inRange(d.wonAt, from, to));
const lostIn = (deals: ReportDeal[], from: string, to: string) => deals.filter((d) => d.stage === "Lost" && inRange(d.lostAt, from, to));

/** Won ÷ (won + lost) by close date in a range, as a whole percent. Null when nothing closed. */
export function closeRate(deals: ReportDeal[], from: string, to: string): number | null {
  const won = wonIn(deals, from, to).length;
  const lost = lostIn(deals, from, to).length;
  return won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null;
}

export const trailing90 = (today: string) => ({ from: addDays(today, -89), to: today });
export const closeRate90 = (deals: ReportDeal[], today: string) => closeRate(deals, trailing90(today).from, today);

/** Average rupee value of deals won in a range. Null when none were won. */
export function avgDeal(deals: ReportDeal[], from: string, to: string): number | null {
  const avg = mean(wonIn(deals, from, to).map((d) => d.valueInr));
  return avg === null ? null : Math.round(avg);
}
export const avgDeal90 = (deals: ReportDeal[], today: string) => avgDeal(deals, trailing90(today).from, today);

export const bookedIn = (deals: ReportDeal[], from: string, to: string) => wonIn(deals, from, to).reduce((total, d) => total + d.valueInr, 0);
export const wonCountIn = (deals: ReportDeal[], from: string, to: string) => wonIn(deals, from, to).length;

/** Average days from a deal's creation to its win, for deals won in the range. */
export function cycleTimeDays(deals: ReportDeal[], from: string, to: string): number | null {
  const avg = mean(wonIn(deals, from, to).map((d) => Math.max(0, daysBetween(d.createdAt, d.wonAt))));
  return avg === null ? null : round1(avg);
}

/** Furthest funnel stage a deal reached, from its history and its current stage (Lost does not count). */
function furthestStage(deal: ReportDeal, history: StageHistoryRow[]): number {
  const seen = history.filter((h) => h.dealId === deal.id).map((h) => stageIndex(h.toStage));
  return Math.max(stageIndex(deal.stage), ...seen, 0);
}

export type FunnelRow = { source: string; lead: number; qualified: number; discovery: number; proposal: number; won: number };

/** Lead → Qualified → Discovery → Proposal → Won by source, for leads and deals created in the range. */
export function funnel(leads: ReportLead[], deals: ReportDeal[], history: StageHistoryRow[], from: string, to: string): FunnelRow[] {
  const rows = new Map<string, FunnelRow>();
  const row = (source: string) => rows.get(source || "Unknown") ?? { source: source || "Unknown", lead: 0, qualified: 0, discovery: 0, proposal: 0, won: 0 };
  leads.filter((l) => inRange(l.createdAt, from, to)).forEach((l) => {
    const r = row(l.source);
    rows.set(r.source, { ...r, lead: r.lead + 1 });
  });
  deals.filter((d) => inRange(d.createdAt, from, to)).forEach((d) => {
    const reached = furthestStage(d, history);
    const r = row(d.source);
    rows.set(r.source, {
      ...r,
      lead: r.lead + (d.leadId === null ? 1 : 0),
      qualified: r.qualified + (reached >= stageIndex("Qualified") ? 1 : 0),
      discovery: r.discovery + (reached >= stageIndex("Discovery") ? 1 : 0),
      proposal: r.proposal + (reached >= stageIndex("Proposal") ? 1 : 0),
      won: r.won + (d.stage === "Won" ? 1 : 0),
    });
  });
  return Array.from(rows.values()).sort((a, b) => b.lead - a.lead || b.won - a.won);
}

export type StageAge = { dealId: number; title: string; stage: string; days: number; stale: boolean };

/** Days each open deal has sat in its current stage, longest first; over 14 days is stale. */
export function daysInStage(deals: ReportDeal[], today: string): StageAge[] {
  return deals
    .filter((d) => d.stage !== "Won" && d.stage !== "Lost")
    .map((d) => {
      const days = Math.max(0, daysBetween(d.stageChangedAt || d.createdAt, today));
      return { dealId: d.id, title: d.title, stage: d.stage, days, stale: days > STALE_STAGE_DAYS };
    })
    .sort((a, b) => b.days - a.days);
}

/** Distinct deals whose first arrival at Qualified or beyond falls in the range. */
export function qualifiedConversations(deals: ReportDeal[], history: StageHistoryRow[], from: string, to: string): number {
  const qualified = stageIndex("Qualified");
  return deals.filter((d) => {
    const arrivals = history.filter((h) => h.dealId === d.id && stageIndex(h.toStage) >= qualified).map((h) => h.at).sort();
    const first = arrivals[0] ?? (stageIndex(d.stage) >= qualified ? d.createdAt : "");
    return inRange(first, from, to);
  }).length;
}

export type LossReason = { reason: string; count: number; valueInr: number; notes: string[] };

/** Deals lost in the range by reason code, with the free-text reasons verbatim. */
export function lossReasons(deals: ReportDeal[], from: string, to: string): LossReason[] {
  const groups = new Map<string, LossReason>();
  lostIn(deals, from, to).forEach((d) => {
    const reason = d.lostReasonCode || "Not recorded";
    const g = groups.get(reason) ?? { reason, count: 0, valueInr: 0, notes: [] };
    groups.set(reason, { reason, count: g.count + 1, valueInr: g.valueInr + d.valueInr, notes: d.lostReason ? [...g.notes, d.lostReason] : g.notes });
  });
  return Array.from(groups.values()).sort((a, b) => b.count - a.count);
}

/** Won revenue grouped by source or service, largest first. */
export function wonBy(deals: ReportDeal[], key: "source" | "service", from: string, to: string) {
  const groups = new Map<string, { key: string; count: number; valueInr: number }>();
  wonIn(deals, from, to).forEach((d) => {
    const name = d[key] || "Unknown";
    const g = groups.get(name) ?? { key: name, count: 0, valueInr: 0 };
    groups.set(name, { key: name, count: g.count + 1, valueInr: g.valueInr + d.valueInr });
  });
  return Array.from(groups.values()).sort((a, b) => b.valueInr - a.valueInr);
}

const REFERRAL_SOURCES = new Set(["Referral", "Partner"]);
export const isReferred = (d: Pick<ReportDeal, "source" | "referredByClientId">) => REFERRAL_SOURCES.has(d.source) || d.referredByClientId !== null;

/** Share of won deals that came by referral or partner, as a whole percent. */
export function referralShare(deals: ReportDeal[], from: string, to: string): { won: number; referred: number; pct: number | null } {
  const won = wonIn(deals, from, to);
  const referred = won.filter(isReferred).length;
  return { won: won.length, referred, pct: won.length ? Math.round((referred / won.length) * 100) : null };
}

/** Utilisation: minutes logged ÷ (weeks × available build hours), as a whole percent. */
export function utilisation(minutesLogged: number, weeks: number, hoursPerWeek: number): number | null {
  const capacity = weeks * hoursPerWeek * 60;
  return capacity > 0 ? Math.round((minutesLogged / capacity) * 100) : null;
}

// ---------------------------------------------------------------- scorecard

export type ScorecardInput = {
  deals: ReportDeal[];
  history: StageHistoryRow[];
  leads: ReportLead[];
  collectedExGstInr: number;
  minutesLogged: number;
  goals: Goal[];
};

/** Actual value of each goal metric over a date range. */
export function periodActuals(input: ScorecardInput, from: string, to: string): Record<GoalMetric, number | null> {
  return {
    booked_inr: bookedIn(input.deals, from, to),
    collected_inr: Math.round(input.collectedExGstInr),
    new_leads: input.leads.filter((l) => inRange(l.createdAt, from, to)).length,
    qualified_conversations: qualifiedConversations(input.deals, input.history, from, to),
    deals_won: wonCountIn(input.deals, from, to),
    close_rate_pct: closeRate(input.deals, from, to),
    avg_deal_inr: avgDeal(input.deals, from, to),
    available_build_hours_week: round1(input.minutesLogged / 60 / weeksIn(from, to)),
    referral_share_pct: referralShare(input.deals, from, to).pct,
  };
}

/** One row per goal metric for a period, plus utilisation against the build-hours goal. */
export function scorecard(input: ScorecardInput, period: string, from: string, to: string): ScoreRow[] {
  const actuals = periodActuals(input, from, to);
  const rows = GOAL_METRICS.map((metric) => {
    const fallback = metric === "referral_share_pct" ? REFERRAL_TARGET_PCT : null;
    return scoreRow(metric, METRIC_INFO[metric].label, METRIC_INFO[metric].unit, actuals[metric], goalFor(input.goals, metric, [period]) ?? fallback);
  });
  const hours = goalFor(input.goals, "available_build_hours_week", [period]) ?? DEFAULT_BUILD_HOURS_WEEK;
  return [...rows, scoreRow("utilisation_pct", "Utilisation", "pct", utilisation(input.minutesLogged, weeksIn(from, to), hours), 100)];
}

/**
 * The dashboard's five-number row: qualified conversations this week, trailing-90 close rate and
 * average deal, booked this quarter, and utilisation over the last four weeks (`minutesLogged`).
 */
export function dashboardScorecard(input: ScorecardInput, today: string): ScoreRow[] {
  const month = today.slice(0, 7);
  const quarter = quarterOf(today);
  const fy = `FY${fyOf(today)}`;
  const goals = (metric: GoalMetric) => goalFor(input.goals, metric, [month, quarter, fy]);
  const monthlyQualified = goalFor(input.goals, "qualified_conversations", [month]);
  const daysInMonth = Number(monthEnd(today).slice(8, 10));
  const quarterFrom = periodBounds(quarter)?.from ?? today;
  const fyBooked = goalFor(input.goals, "booked_inr", [fy]);
  const hours = goalFor(input.goals, "available_build_hours_week", [month, quarter, fy]) ?? DEFAULT_BUILD_HOURS_WEEK;
  return [
    scoreRow("qualified_conversations", "Qualified conversations this week", "count", qualifiedConversations(input.deals, input.history, weekStart(today), today), monthlyQualified === null ? null : round1((monthlyQualified * 7) / daysInMonth)),
    scoreRow("close_rate_pct", "Close rate (90 days)", "pct", closeRate90(input.deals, today), goals("close_rate_pct")),
    scoreRow("avg_deal_inr", "Average deal (90 days)", "inr", avgDeal90(input.deals, today), goals("avg_deal_inr")),
    scoreRow("booked_inr", "Booked this quarter", "inr", bookedIn(input.deals, quarterFrom, today), goalFor(input.goals, "booked_inr", [quarter]) ?? (fyBooked === null ? null : Math.round(fyBooked / 4))),
    scoreRow("utilisation_pct", "Utilisation (4 weeks)", "pct", utilisation(input.minutesLogged, 4, hours), 100),
  ];
}

// ---------------------------------------------------------------- dashboard v3

export type DashboardV3 = Dashboard & {
  scorecard: ScoreRow[];
  collectedExGstThisMonth: number;
  payrollThisMonth: number;
  unbilledMilestones: { count: number; valueInr: number };
  quotesOut: { count: number; valueInr: number; expiring: number };
  mrrInr: number;
  renewalsDue30: number;
  /** ISO time of the latest payment-details change in the last 14 days, or "". */
  paymentDetailsChangedAt: string;
  lastBackupAt: string;
};

// ---------------------------------------------------------------- documents and API shapes

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** app_docs "cash": the bank balance typed in by the owner, the forecast's starting point. */
export const cashDoc = z.object({ balance: z.coerce.number().min(-10_000_000_000).max(10_000_000_000).default(0), asOf: isoDay.or(z.literal("")).default("") });
export type CashDoc = z.infer<typeof cashDoc>;

/** app_docs "desk": written by Cubic Desk after each successful backup. */
export const deskDoc = z.object({ lastBackupAt: z.string().max(40).default("") });
export const backupPing = z.object({ at: z.string().datetime({ offset: true }) });

export const reviewInput = z.object({
  notes: z.string().trim().max(4000).default(""),
  decision: z.string().trim().max(600).default(""),
  /** Freeze (or refreeze) the snapshot with today's numbers. */
  freeze: z.boolean().default(false),
});

export type WeeklySnapshot = {
  week: string;
  from: string;
  to: string;
  newLeads: number;
  qualified: number;
  dealsWon: number;
  bookedInr: number;
  collectedExGstInr: number;
  receivableInr: number;
  overdueInr: number;
  openPipelineInr: number;
  weightedPipelineInr: number;
  scorecard: ScoreRow[];
  frozenAt: string;
};
export type Review = { week: string; notes: string; decision: string; snapshot: WeeklySnapshot | null; updatedAt: string };
export type WeeklyReport = { week: string; review: Review | null; live: WeeklySnapshot };

export type ScorecardReport = { period: string; from: string; to: string; rows: ScoreRow[] };
export type SalesReport = {
  from: string;
  to: string;
  funnel: FunnelRow[];
  closeRate: number | null;
  avgDeal: number | null;
  cycleTimeDays: number | null;
  daysInStage: StageAge[];
  lossReasons: LossReason[];
  wonBySource: Array<{ key: string; count: number; valueInr: number }>;
  wonByService: Array<{ key: string; count: number; valueInr: number }>;
  referral: { won: number; referred: number; pct: number | null; targetPct: number };
  noReferralAsk: Array<{ projectId: number; name: string; clientName: string; deliveredAt: string }>;
};

export type HealthCheck = { id: string; label: string; ok: boolean; detail: string; fixHref: string };

export type AuditEntry = {
  id: number;
  at: string;
  userId: number | null;
  userName: string;
  ipHash: string;
  action: string;
  entity: string;
  entityId: string;
  before: string;
  after: string;
};
export type AuditPage = { entries: AuditEntry[]; nextBefore: number | null };
export type PnlReport = Pnl & { registered: boolean };
export type ReceivablesReport = { today: string; fy: string; ageing: Ageing; revenueByClient: Array<{ clientId: number; clientName: string; valueInr: number }> };
export type CashflowReport = CashForecast & { balance: number; asOf: string; pipelineIncluded: boolean; gstRegistered: boolean; missingFx: string[] };
