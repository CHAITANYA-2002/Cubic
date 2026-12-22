import { Hono } from "hono";
import { z } from "zod";
import { todayIso } from "../../shared/os";
import {
  addDays,
  avgDeal,
  closeRate,
  collectedExGst,
  cycleTimeDays,
  daysInStage,
  funnel,
  goalPeriod,
  goalsInput,
  lossReasons,
  periodBounds,
  REFERRAL_TARGET_PCT,
  referralShare,
  scorecard,
  wonBy,
  type ScorecardReport,
  type SalesReport,
} from "../../shared/reports";
import type { D1Database } from "../db/d1";
import type { AppEnv } from "../env";
import { HttpError, readJson } from "../http";
import { audit } from "../security/audit";
import { loadClientNames, loadDeals, loadGoals, loadHistory, loadInvoices, loadLeads, loadPayments, minutesLogged, num, rows, str } from "./data";

// Scorecard, goals and the sales report. Guarded by the "reports" area in server/app.ts.

export const salesReportRoutes = new Hono<AppEnv>();

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const rangeInput = z.object({ from: isoDay.optional(), to: isoDay.optional() });

/** ?from&to, defaulting to the last 90 days. */
function rangeOf(query: Record<string, string>) {
  const parsed = rangeInput.parse(query);
  const to = parsed.to ?? todayIso();
  const from = parsed.from ?? addDays(to, -89);
  if (from > to) throw new HttpError(400, "from must be on or before to");
  return { from, to };
}

async function collectedExGstIn(db: D1Database, from: string, to: string): Promise<number> {
  const [payments, invoices] = await Promise.all([loadPayments(db), loadInvoices(db)]);
  const byId = new Map(invoices.map((inv) => [inv.id, inv]));
  return payments.filter((p) => p.date >= from && p.date <= to).reduce((total, p) => total + collectedExGst(p, byId.get(p.invoiceId)), 0);
}

salesReportRoutes.get("/api/os/reports/scorecard", async (c) => {
  const db = c.env.DB;
  const period = goalPeriod.parse(c.req.query("period") || todayIso().slice(0, 7));
  const bounds = periodBounds(period);
  if (!bounds) throw new HttpError(400, "Unknown period");
  const [deals, history, leads, goals, minutes, collected] = await Promise.all([
    loadDeals(db),
    loadHistory(db),
    loadLeads(db),
    loadGoals(db),
    minutesLogged(db, bounds.from, bounds.to),
    collectedExGstIn(db, bounds.from, bounds.to),
  ]);
  const report: ScorecardReport = { period, ...bounds, rows: scorecard({ deals, history, leads, goals, minutesLogged: minutes, collectedExGstInr: collected }, period, bounds.from, bounds.to) };
  return c.json(report);
});

/** Delivered projects with no referral ask logged on the project or its account. */
async function noReferralAsk(db: D1Database) {
  const [projects, names] = await Promise.all([
    rows(
      db,
      `SELECT p.id, p.name, p.client_id, p.delivered_at FROM projects p
        WHERE p.status = 'Delivered'
          AND NOT EXISTS (SELECT 1 FROM timeline t WHERE t.kind = 'referral_ask'
                AND ((t.entity = 'project' AND t.entity_id = p.id) OR (t.entity = 'client' AND t.entity_id = p.client_id)))
        ORDER BY p.delivered_at DESC LIMIT 50`,
    ),
    loadClientNames(db),
  ]);
  return projects.map((p) => ({ projectId: num(p.id), name: str(p.name), clientName: names.get(num(p.client_id)) ?? "", deliveredAt: str(p.delivered_at) }));
}

salesReportRoutes.get("/api/os/reports/sales", async (c) => {
  const db = c.env.DB;
  const { from, to } = rangeOf(c.req.query());
  const [deals, history, leads, asks] = await Promise.all([loadDeals(db), loadHistory(db), loadLeads(db), noReferralAsk(db)]);
  const referral = referralShare(deals, from, to);
  const report: SalesReport = {
    from,
    to,
    funnel: funnel(leads, deals, history, from, to),
    closeRate: closeRate(deals, from, to),
    avgDeal: avgDeal(deals, from, to),
    cycleTimeDays: cycleTimeDays(deals, from, to),
    daysInStage: daysInStage(deals, todayIso()),
    lossReasons: lossReasons(deals, from, to),
    wonBySource: wonBy(deals, "source", from, to),
    wonByService: wonBy(deals, "service", from, to),
    referral: { ...referral, targetPct: REFERRAL_TARGET_PCT },
    noReferralAsk: asks,
  };
  return c.json(report);
});

salesReportRoutes.get("/api/os/goals", async (c) => {
  const period = c.req.query("period");
  const goals = await loadGoals(c.env.DB);
  return c.json(period ? goals.filter((g) => g.period === goalPeriod.parse(period)) : goals);
});

/** Replaces one period's goals with the list sent. */
salesReportRoutes.put("/api/os/goals", async (c) => {
  const db = c.env.DB;
  const input = goalsInput.parse(await readJson(c));
  const stamp = new Date().toISOString();
  const before = (await loadGoals(db)).filter((g) => g.period === input.period);
  await db.batch([
    db.prepare("DELETE FROM goals WHERE period = ?").bind(input.period),
    ...input.goals.map((g) => db.prepare("INSERT INTO goals (period, metric, target, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(input.period, g.metric, g.target, stamp, stamp)),
    await audit(c, { action: "goals.update", entity: "goals", entityId: input.period, before, after: input.goals }),
  ]);
  return c.json((await loadGoals(db)).filter((g) => g.period === input.period));
});
