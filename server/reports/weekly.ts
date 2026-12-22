import { Hono } from "hono";
import { z } from "zod";
import { todayIso } from "../../shared/os";
import {
  addDays,
  bookedIn,
  collectedExGst,
  dashboardScorecard,
  invoiceOpenBalance,
  isOpenInvoice,
  qualifiedConversations,
  reviewInput,
  weekStart,
  wonCountIn,
  type Review,
  type WeeklyReport,
  type WeeklySnapshot,
} from "../../shared/reports";
import type { D1Database } from "../db/d1";
import type { AppEnv } from "../env";
import { HttpError, readJson } from "../http";
import { loadCreditNotes, loadDeals, loadGoals, loadHistory, loadInvoices, loadLeads, loadPayments, minutesLogged, rows, str } from "./data";

// The Monday review: a live snapshot of the week, frozen when saved, plus notes and the one decision.

export const weeklyRoutes = new Hono<AppEnv>();

const round = (n: number) => Math.round(n);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Zod still runs a refine after a failed regex, so check the shape and the date again here. */
const isMonday = (value: string) =>
  ISO_DAY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && weekStart(value) === value;

const weekParam = z
  .string()
  .regex(ISO_DAY, "Use the Monday as YYYY-MM-DD")
  .refine(isMonday, "A review week starts on a Monday");

async function moneyNow(db: D1Database, from: string, to: string, today: string) {
  const [invoices, payments, credits] = await Promise.all([loadInvoices(db), loadPayments(db), loadCreditNotes(db)]);
  const byId = new Map(invoices.map((inv) => [inv.id, inv]));
  const open = invoices.filter(isOpenInvoice).map((inv) => ({ inv, inr: invoiceOpenBalance(inv, payments, credits) * (inv.fxToInr || 1) }));
  return {
    collectedExGstInr: round(payments.filter((p) => p.date >= from && p.date <= to).reduce((s, p) => s + collectedExGst(p, byId.get(p.invoiceId)), 0)),
    receivableInr: round(open.reduce((s, o) => s + o.inr, 0)),
    overdueInr: round(open.filter((o) => o.inv.dueDate && o.inv.dueDate < today).reduce((s, o) => s + o.inr, 0)),
  };
}

/** The week's numbers as of now. Receivables are always "today", since they cannot be rewound. */
export async function liveSnapshot(db: D1Database, week: string): Promise<WeeklySnapshot> {
  const today = todayIso();
  const to = addDays(week, 6);
  const asOf = to < today ? to : today;
  const [deals, history, leads, goals, minutes, money] = await Promise.all([
    loadDeals(db),
    loadHistory(db),
    loadLeads(db),
    loadGoals(db),
    minutesLogged(db, addDays(asOf, -27), asOf),
    moneyNow(db, week, to, today),
  ]);
  const open = deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  return {
    week,
    from: week,
    to,
    newLeads: leads.filter((l) => l.createdAt.slice(0, 10) >= week && l.createdAt.slice(0, 10) <= to).length,
    qualified: qualifiedConversations(deals, history, week, to),
    dealsWon: wonCountIn(deals, week, to),
    bookedInr: bookedIn(deals, week, to),
    ...money,
    openPipelineInr: open.reduce((s, d) => s + d.valueInr, 0),
    weightedPipelineInr: round(open.reduce((s, d) => s + (d.valueInr * d.probability) / 100, 0)),
    scorecard: dashboardScorecard({ deals, history, leads, goals, minutesLogged: minutes, collectedExGstInr: money.collectedExGstInr }, asOf),
    frozenAt: "",
  };
}

const parseSnapshot = (value: string): WeeklySnapshot | null => {
  try {
    const parsed = JSON.parse(value || "{}") as Partial<WeeklySnapshot>;
    return parsed && parsed.week ? (parsed as WeeklySnapshot) : null;
  } catch {
    return null;
  }
};

async function loadReview(db: D1Database, week: string): Promise<Review | null> {
  const [row] = await rows(db, "SELECT week, notes, decision, snapshot, updated_at FROM reviews WHERE week = ?", [week]);
  return row ? { week: str(row.week), notes: str(row.notes), decision: str(row.decision), snapshot: parseSnapshot(str(row.snapshot)), updatedAt: str(row.updated_at) } : null;
}

weeklyRoutes.get("/api/os/reports/weekly", async (c) => {
  const week = weekParam.parse(c.req.query("week") || weekStart(todayIso()));
  const [review, live] = await Promise.all([loadReview(c.env.DB, week), liveSnapshot(c.env.DB, week)]);
  const report: WeeklyReport = { week, review, live };
  return c.json(report);
});

weeklyRoutes.get("/api/os/reviews", async (c) => {
  const list = await rows(c.env.DB, "SELECT week, decision, updated_at FROM reviews ORDER BY week DESC LIMIT 26");
  return c.json(list.map((r) => ({ week: str(r.week), decision: str(r.decision), updatedAt: str(r.updated_at) })));
});

weeklyRoutes.get("/api/os/reviews/:week", async (c) => {
  const review = await loadReview(c.env.DB, weekParam.parse(c.req.param("week")));
  if (!review) throw new HttpError(404, "No review saved for that week yet");
  return c.json(review);
});

/** Saves notes and the decision. The snapshot is frozen on the first save, or again when asked. */
weeklyRoutes.put("/api/os/reviews/:week", async (c) => {
  const db = c.env.DB;
  const week = weekParam.parse(c.req.param("week"));
  const input = reviewInput.parse(await readJson(c));
  const existing = await loadReview(db, week);
  const snapshot = input.freeze || !existing?.snapshot ? { ...(await liveSnapshot(db, week)), frozenAt: new Date().toISOString() } : existing.snapshot;
  const stamp = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO reviews (week, notes, decision, snapshot, created_by, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
       ON CONFLICT(week) DO UPDATE SET notes = ?2, decision = ?3, snapshot = ?4, updated_at = ?6`,
    )
    .bind(week, input.notes, input.decision, JSON.stringify(snapshot), c.get("user").id, stamp)
    .run();
  return c.json(await loadReview(db, week));
});
