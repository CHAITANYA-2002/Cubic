import { Hono } from "hono";
import {
  isBreached,
  statusStamps,
  ticketDueBy,
  ticketInput,
  ticketLogInput,
  type Ticket,
  type TicketInput,
  type TicketLogEntry,
  type TicketView,
} from "../../shared/care";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { allowedAssignee, assertAdmin, assertMayTouch, scopeWhere } from "../crm/access";
import { audit } from "../security/audit";
import { allRows, found, nowIso, requireClient, requireProjectOf, str } from "./common";
import { tickets } from "./tables";

/** Support tickets with an SLA clock: /api/os/tickets. Sales/delivery see their own and unassigned. */
export const ticketRoutes = new Hono<AppEnv>();

const SELECT = "SELECT t.*, c.name AS client_name FROM tickets t LEFT JOIN clients c ON c.id = t.client_id";
const MAX_LOG = 300;

function toView(row: Record<string, unknown>, now: string): TicketView {
  const ticket = tickets.fromRow(row);
  return { ...ticket, clientName: str(row.client_name), breached: isBreached(ticket, now) };
}

type PlanTerms = { id: number; responseHours: number } | null;

/** The plan a ticket runs under: the one asked for (same account), else the account's active plan. */
export async function planFor(db: D1Database, clientId: number, requested: number | null): Promise<PlanTerms> {
  const sql = requested
    ? "SELECT id, client_id, response_hours FROM care_plans WHERE id = ?"
    : "SELECT id, client_id, response_hours FROM care_plans WHERE client_id = ? AND status = 'Active' ORDER BY id DESC LIMIT 1";
  const row = await db.prepare(sql).bind(requested ?? clientId).first<{ id: number; client_id: number; response_hours: number }>();
  if (!row) {
    if (requested) throw new HttpError(400, "Choose an existing care plan");
    return null;
  }
  if (Number(row.client_id) !== clientId) throw new HttpError(400, "That care plan belongs to another account");
  return { id: Number(row.id), responseHours: Number(row.response_hours) };
}

async function viewById(db: D1Database, id: number): Promise<TicketView> {
  return toView(found(await db.prepare(`${SELECT} WHERE t.id = ?`).bind(id).first(), "Ticket not found"), nowIso());
}

async function loadTouchable(db: D1Database, id: number, user: UserRow): Promise<Ticket> {
  const ticket = found(await tickets.byId(db, id), "Ticket not found");
  assertMayTouch(user, ticket.assignedTo);
  return ticket;
}

ticketRoutes.get("/api/os/tickets", async (c) => {
  const user = c.get("user");
  const scope = scopeWhere(user, "t.assigned_to");
  const where: string[] = scope.where ? [scope.where] : [];
  const params: unknown[] = [...scope.params];
  const clientId = Number(c.req.query("clientId"));
  if (Number.isInteger(clientId) && clientId > 0) {
    where.push("t.client_id = ?");
    params.push(clientId);
  }
  if (c.req.query("open") === "1") where.push("t.status <> 'Resolved'");
  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY t.id DESC LIMIT 500`;
  const now = nowIso();
  return c.json((await allRows(c.env.DB, sql, params)).map((row) => toView(row, now)));
});

ticketRoutes.get("/api/os/tickets/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  await loadTouchable(db, id, c.get("user"));
  return c.json(await viewById(db, id));
});

ticketRoutes.post("/api/os/tickets", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const input = ticketInput.parse(await readJson(c));
  await requireClient(db, input.clientId);
  await requireProjectOf(db, input.projectId, input.clientId);
  const plan = await planFor(db, input.clientId, input.carePlanId);
  const stamp = nowIso();
  const row: Omit<Ticket, "id"> = {
    ...input,
    carePlanId: plan?.id ?? null,
    assignedTo: allowedAssignee(user, input.assignedTo, null),
    log: [],
    openedAt: stamp,
    dueBy: ticketDueBy(stamp, plan?.responseHours),
    ...statusStamps({ status: "Open", firstResponseAt: "", resolvedAt: "" }, input.status, stamp),
    updatedAt: stamp,
  };
  const saved = found(tickets.firstRow(await tickets.insert(db, row).run()), "Ticket not saved");
  return c.json(await viewById(db, saved.id), 201);
});

ticketRoutes.patch("/api/os/tickets/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const previous = await loadTouchable(db, id, user);
  const body = await readJson(c);
  const { id: _id, log: _log, openedAt: _o, dueBy: _d, firstResponseAt: _f, resolvedAt: _r, updatedAt: _u, ...current } = previous;
  const input: TicketInput = ticketInput.parse({ ...current, ...body, clientId: previous.clientId });
  await requireProjectOf(db, input.projectId, input.clientId);
  const planChanged = "carePlanId" in body && input.carePlanId !== previous.carePlanId;
  const plan = planChanged ? (input.carePlanId ? await planFor(db, input.clientId, input.carePlanId) : null) : undefined;
  const stamp = nowIso();
  await tickets
    .update(db, id, {
      ...input,
      assignedTo: allowedAssignee(user, "assignedTo" in body ? input.assignedTo : undefined, previous.assignedTo),
      ...(plan !== undefined ? { carePlanId: plan?.id ?? null, dueBy: ticketDueBy(previous.openedAt, plan?.responseHours) } : {}),
      ...statusStamps(previous, input.status, stamp),
      updatedAt: stamp,
    })
    .run();
  return c.json(await viewById(db, id));
});

/** A staff note. The first one counts as the first response; minutes add to the ticket's total. */
ticketRoutes.post("/api/os/tickets/:id/log", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const previous = await loadTouchable(db, id, user);
  const input = ticketLogInput.parse(await readJson(c));
  const stamp = nowIso();
  const entry: TicketLogEntry = { at: stamp, by: user.name, text: input.text, visibleToClient: input.visibleToClient, minutes: input.minutes };
  await tickets
    .update(db, id, {
      log: [...previous.log, entry].slice(-MAX_LOG),
      minutes: previous.minutes + input.minutes,
      firstResponseAt: previous.firstResponseAt || stamp,
      updatedAt: stamp,
    })
    .run();
  return c.json(await viewById(db, id));
});

/** Owners and admins can remove spam or duplicate tickets. */
ticketRoutes.delete("/api/os/tickets/:id", async (c) => {
  const db = c.env.DB;
  assertAdmin(c.get("user"));
  const id = parseId(c);
  const previous = found(await tickets.byId(db, id), "Ticket not found");
  await db.batch([tickets.remove(db, id), await audit(c, { action: "record.delete", entity: "ticket", entityId: id, before: previous })]);
  return c.body(null, 204);
});
