import { Hono } from "hono";
import { todayIso, type Dashboard } from "../../shared/os";
import { can, seesEverything } from "../../shared/team";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { activity, bookings, clients, deals, invoices, projects, tasks, type UserRow } from "../db/tables";
import { scopeWhere } from "../crm/access";
import { extendDashboard } from "../reports/dashboard";
import { redactDashboard, redactState } from "../security/redact";
import { buildDashboard } from "./dashboard";
import { runRecurring } from "./extras";
import { defaultSettings, loadSettings } from "./settings";

/** State and dashboard. Mounted behind requireUser. Backup export and settings live in backup.ts. */
export const coreRoutes = new Hono<AppEnv>();

/** Everything a view needs, cut to what the role may see. */
coreRoutes.get("/api/os/state", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const dealScope = scopeWhere(user);
  const [dealRows, clientRows, projectRows, invoiceRows, settings] = await Promise.all([
    can(user.role, "pipeline") ? deals.all(db, dealScope.where, dealScope.params) : Promise.resolve([]),
    can(user.role, "clients") ? clients.all(db) : Promise.resolve([]),
    can(user.role, "projects") || can(user.role, "invoices") ? projects.all(db) : Promise.resolve([]),
    can(user.role, "invoices") ? invoices.all(db) : Promise.resolve([]),
    can(user.role, "invoices") || can(user.role, "settings") ? loadSettings(db) : Promise.resolve(defaultSettings),
  ]);
  return c.json(redactState({ deals: dealRows, clients: clientRows, projects: projectRows, invoices: invoiceRows, settings }, user.role));
});

const count = async (db: D1Database, sql: string, params: unknown[] = []) => (await db.prepare(sql).bind(...params).first<{ n: number }>())?.n ?? 0;

async function workspaceExtras(db: D1Database, user: UserRow, base: Dashboard): Promise<Dashboard> {
  const today = todayIso();
  const month = today.slice(0, 7);
  const nowIso = new Date().toISOString();
  const mine = seesEverything(user.role) ? "" : " AND (assigned_to IS NULL OR assigned_to = ?)";
  const mineParams = seesEverything(user.role) ? [] : [user.id];
  const hostScope = seesEverything(user.role) ? "" : " AND host_id = ?";

  const [openTasks, overdueTasks, dueTaskRows, callRows, callsToday, openChats, chatsToday, sources] = await Promise.all([
    count(db, "SELECT COUNT(*) AS n FROM tasks WHERE done = 0 AND assigned_to = ?", [user.id]),
    count(db, "SELECT COUNT(*) AS n FROM tasks WHERE done = 0 AND assigned_to = ? AND due_date <> '' AND due_date < ?", [user.id, today]),
    tasks.all(db, `done = 0 AND due_date <> '' AND due_date <= ?${mine}`, [today, ...mineParams]),
    bookings.all(db, `status = 'Scheduled' AND end_at >= ?${hostScope}`, [nowIso, ...mineParams]),
    count(db, `SELECT COUNT(*) AS n FROM bookings WHERE status = 'Scheduled' AND substr(start_at, 1, 10) = ?${hostScope}`, [today, ...mineParams]),
    can(user.role, "chats") ? count(db, "SELECT COUNT(*) AS n FROM chats WHERE status = 'Open'") : Promise.resolve(0),
    can(user.role, "chats") ? count(db, "SELECT COUNT(*) AS n FROM chats WHERE substr(created_at, 1, 10) = ?", [today]) : Promise.resolve(0),
    db.prepare(`SELECT source, COUNT(*) AS n FROM leads WHERE substr(created_at, 1, 7) = ?${mine} GROUP BY source ORDER BY n DESC`).bind(month, ...mineParams).all<{ source: string; n: number }>(),
  ]);
  return {
    ...base,
    myOpenTasks: openTasks,
    myOverdueTasks: overdueTasks,
    dueTasks: dueTaskRows
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 8)
      .map(({ id, title, dueDate, priority, entityLabel }) => ({ id, title, dueDate, priority, entityLabel })),
    upcomingCalls: callRows
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, 6)
      .map(({ id, name, company, startAt, channel, hostId }) => ({ id, name, company, startAt, channel, hostId })),
    callsToday,
    openChats,
    chatsToday,
    leadsBySource: can(user.role, "leads") ? sources.results.map((row) => ({ source: row.source, count: Number(row.n) })) : [],
  };
}

coreRoutes.get("/api/os/dashboard", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const today = todayIso();
  const scope = scopeWhere(user);
  // Monthly care-plan drafts are issued lazily, on the first dashboard load of the day they fall due.
  if (can(user.role, "invoices")) await runRecurring(db);
  const [dealRows, projectRows, invoiceRows, recent, settings, fresh] = await Promise.all([
    // Roles without the pipeline never load deals at all.
    can(user.role, "pipeline") ? deals.all(db, scope.where, scope.params) : Promise.resolve([]),
    can(user.role, "projects") || seesEverything(user.role) ? projects.all(db) : Promise.resolve([]),
    can(user.role, "invoices") ? invoices.all(db) : Promise.resolve([]),
    seesEverything(user.role) ? db.prepare("SELECT * FROM activity ORDER BY id DESC LIMIT 12").all() : Promise.resolve({ results: [] }),
    loadSettings(db),
    can(user.role, "leads")
      ? db.prepare(`SELECT COUNT(*) AS n FROM leads WHERE status = 'New'${scope.where ? ` AND ${scope.where}` : ""}`).bind(...scope.params).first<{ n: number }>()
      : Promise.resolve({ n: 0 }),
  ]);
  const base = buildDashboard({
    deals: dealRows,
    projects: projectRows.filter((p) => p.status === "Active" || p.status === "Planning" || p.status === "Review"),
    invoices: invoiceRows,
    activity: recent.results.map(activity.fromRow),
    settings,
    newLeads: fresh?.n ?? 0,
  });
  const full = await extendDashboard(c, await workspaceExtras(db, user, base), { deals: dealRows, projects: projectRows, invoices: invoiceRows, settings }, today);
  return c.json(redactDashboard(full, user.role));
});
