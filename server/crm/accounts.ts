import { Hono } from "hono";
import { accountStageFilter, isDormant, type AccountDetail, type AccountLead, type AccountProject, type AccountRow, type AccountTimelineEntry } from "../../shared/accounts";
import { todayIso, type Client, type Project } from "../../shared/os";
import { can, seesEverything } from "../../shared/team";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { clients, deals, projects, type UserRow } from "../db/tables";
import { HttpError, parseId } from "../http";
import { assertMayTouch } from "./access";
import { required } from "../os/records";
import { lastTouchOf } from "./account-store";
import { contacts } from "./tables";

/** The Accounts tab (clients area): list with health, one account, and its merged timeline. */
export const accountRoutes = new Hono<AppEnv>();

type Row = Record<string, unknown>;
const ACTIVE_PROJECT = "('Planning', 'Active', 'Review')";

/** Sales and delivery count only deals and leads assigned to them or unassigned. */
const ownScope = (user: UserRow, alias: string) => (seesEverything(user.role) ? { sql: "", params: [] as unknown[] } : { sql: ` AND (${alias}.assigned_to IS NULL OR ${alias}.assigned_to = ?)`, params: [user.id] as unknown[] });

function listSql(user: UserRow, stageSql: string) {
  // Without the pipeline area the deal count is a literal 0, so its scope parameter must not be bound.
  const deal = can(user.role, "pipeline") ? ownScope(user, "d") : null;
  const openDeals = deal ? `(SELECT COUNT(*) FROM deals d WHERE d.client_id = c.id AND d.stage NOT IN ('Won', 'Lost')${deal.sql})` : "0";
  const activeProjects = can(user.role, "projects") || can(user.role, "invoices") ? `(SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id AND p.status IN ${ACTIVE_PROJECT})` : "0";
  const sql = `SELECT c.*, COALESCE(v.last_touch_at, '') AS last_touch_at, ${openDeals} AS open_deals, ${activeProjects} AS active_projects,
      COALESCE((SELECT ct.name FROM contacts ct WHERE ct.client_id = c.id ORDER BY ct.is_primary DESC, ct.id LIMIT 1), '') AS primary_contact
    FROM clients c LEFT JOIN v_account_last_touch v ON v.client_id = c.id
    WHERE ${stageSql} ORDER BY c.id DESC`;
  return { sql, params: deal?.params ?? [] };
}

function toAccountRow(row: Row, today: string): AccountRow {
  const client = clients.fromRow(row);
  const lastTouchAt = String(row.last_touch_at ?? "");
  return {
    ...client,
    lastTouchAt,
    dormant: isDormant({ lastTouchAt, createdAt: client.createdAt }, today),
    openDeals: Number(row.open_deals ?? 0),
    activeProjects: Number(row.active_projects ?? 0),
    primaryContact: String(row.primary_contact ?? ""),
  };
}

/** Targets belong to Outreach (the leads area); sales see only their own or unassigned ones. */
function stageWhere(user: UserRow, stage: string): { sql: string; params: unknown[] } {
  // Targets live in Outreach; "all" here means every other stage.
  if (stage === "all") return { sql: "c.stage <> 'Target'", params: [] };
  if (stage !== "Target") return { sql: "c.stage = ?", params: [stage] };
  if (!can(user.role, "leads")) return { sql: "0", params: [] };
  const own = ownScope(user, "c");
  return { sql: `c.stage = ?${own.sql}`, params: [stage, ...own.params] };
}

function assertMaySeeAccount(user: UserRow, account: Client): void {
  if (account.stage !== "Target") return;
  if (!can(user.role, "leads")) throw new HttpError(404, "Account not found");
  assertMayTouch(user, account.assignedTo);
}

accountRoutes.get("/api/os/accounts", async (c) => {
  const user = c.get("user");
  const stage = accountStageFilter.parse(c.req.query("stage") ?? "all");
  const where = stageWhere(user, stage);
  const { sql, params } = listSql(user, where.sql);
  const bound = [...params, ...where.params];
  // The scope parameter (if any) comes first in the SQL text, then the stage.
  const { results } = await c.env.DB.prepare(sql).bind(...bound).all<Row>();
  const today = todayIso();
  return c.json(results.map((row) => toAccountRow(row, today)));
});

/** Delivery sees project status and dates; budgets only reach the money roles. */
const projectSummary = (user: UserRow) => (project: Project): AccountProject => {
  const money = can(user.role, "invoices");
  const { id, name, status, service, startDate, dueDate } = project;
  return { id, name, status, service, startDate, dueDate, budget: money ? project.budgetInr : null, currency: money ? project.currency : null };
};

async function leadsOf(db: D1Database, user: UserRow, clientId: number): Promise<AccountLead[]> {
  if (!can(user.role, "leads")) return [];
  const scope = ownScope(user, "l");
  const { results } = await db.prepare(`SELECT l.id, l.name, l.status, l.source, l.created_at FROM leads l WHERE l.client_id = ?${scope.sql} ORDER BY l.id DESC LIMIT 50`).bind(clientId, ...scope.params).all<Row>();
  return results.map((r) => ({ id: Number(r.id), name: String(r.name), status: String(r.status), source: String(r.source), createdAt: String(r.created_at) }));
}

async function dealsOf(db: D1Database, user: UserRow, clientId: number) {
  if (!can(user.role, "pipeline")) return [];
  return seesEverything(user.role) ? deals.all(db, "client_id = ?", [clientId]) : deals.all(db, "client_id = ? AND (assigned_to IS NULL OR assigned_to = ?)", [clientId, user.id]);
}

async function projectsOf(db: D1Database, user: UserRow, clientId: number): Promise<Project[]> {
  return can(user.role, "projects") || can(user.role, "invoices") ? projects.all(db, "client_id = ?", [clientId]) : [];
}

accountRoutes.get("/api/os/accounts/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const account: Client = required(await clients.byId(db, id), "Account not found");
  assertMaySeeAccount(user, account);
  const [people, dealRows, projectRows, leadRows, lastTouchAt] = await Promise.all([
    db.prepare("SELECT * FROM contacts WHERE client_id = ? ORDER BY is_primary DESC, id").bind(id).all<Row>(),
    dealsOf(db, user, id),
    projectsOf(db, user, id),
    leadsOf(db, user, id),
    lastTouchOf(db, id),
  ]);
  const detail: AccountDetail = {
    account,
    lastTouchAt,
    dormant: isDormant({ lastTouchAt, createdAt: account.createdAt }, todayIso()),
    contacts: people.results.map(contacts.fromRow),
    deals: dealRows,
    projects: projectRows.map(projectSummary(user)),
    leads: leadRows,
  };
  return c.json(detail);
});

/** Account + its leads, deals and projects (each only when the role may open it), newest first. */
accountRoutes.get("/api/os/accounts/:id/timeline", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const account = required(await clients.byId(db, id), "Account not found");
  assertMaySeeAccount(user, account);
  const [dealRows, projectRows, leadRows] = await Promise.all([dealsOf(db, user, id), projectsOf(db, user, id), leadsOf(db, user, id)]);
  const showProjects = can(user.role, "projects") ? projectRows : [];
  const labels = new Map<string, string>([
    [`client-${id}`, account.company || account.name],
    ...dealRows.map((d) => [`deal-${d.id}`, `Deal · ${d.title}`] as [string, string]),
    ...showProjects.map((p) => [`project-${p.id}`, `Project · ${p.name}`] as [string, string]),
    ...leadRows.map((l) => [`lead-${l.id}`, `Lead · ${l.name}`] as [string, string]),
  ]);
  const ids = (rows: Array<{ id: number }>) => JSON.stringify(rows.map((row) => row.id));
  const { results } = await db
    .prepare(
      `SELECT * FROM timeline
        WHERE (entity = 'client' AND entity_id = ?1)
           OR (entity = 'deal' AND entity_id IN (SELECT value FROM json_each(?2)))
           OR (entity = 'project' AND entity_id IN (SELECT value FROM json_each(?3)))
           OR (entity = 'lead' AND entity_id IN (SELECT value FROM json_each(?4)))
        ORDER BY at DESC, id DESC LIMIT 200`,
    )
    .bind(id, ids(dealRows), ids(showProjects), ids(leadRows))
    .all<Row>();
  const entries: AccountTimelineEntry[] = results.map((r) => ({
    id: Number(r.id),
    entity: String(r.entity),
    entityId: Number(r.entity_id),
    kind: String(r.kind),
    text: String(r.text),
    userName: String(r.user_name),
    at: String(r.at),
    label: labels.get(`${String(r.entity)}-${String(r.entity_id)}`) ?? "",
  }));
  return c.json(entries);
});
