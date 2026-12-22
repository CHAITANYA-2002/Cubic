import { Hono, type Context } from "hono";
import {
  RENEWAL_KINDS,
  expenseCategoryFor,
  nextRenewalAfter,
  renewalInput,
  renewedInput,
  subscriptionRenewedInput,
  type Renewal,
  type RenewalView,
} from "../../shared/care";
import type { Expense } from "../../shared/crm";
import type { D1Database } from "../db/d1";
import { expenses, type UserRow } from "../db/tables";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { audit } from "../security/audit";
import { allRows, found, nowIso, requireClient, requireProjectOf, seesMoney, str, todayIst } from "./common";
import { renewals } from "./tables";

// One renewals table, two registers:
//   client assets      /api/os/renewals                   (area "care", client_id IS NOT NULL)
//   firm subscriptions /api/os/compliance/subscriptions   (area "compliance", client_id IS NULL)
// Each register only ever reads or writes its own rows, so the two guards cannot be crossed.

type Register = { base: string; firm: boolean; label: string };
const ASSETS: Register = { base: "/api/os/renewals", firm: false, label: "Client asset" };
const SUBSCRIPTIONS: Register = { base: "/api/os/compliance/subscriptions", firm: true, label: "Subscription" };

const SELECT = "SELECT r.*, c.name AS client_name FROM renewals r LEFT JOIN clients c ON c.id = r.client_id";
const ownRows = (register: Register) => (register.firm ? "r.client_id IS NULL" : "r.client_id IS NOT NULL");

function toView(row: Record<string, unknown>, user: UserRow): RenewalView {
  const view = { ...renewals.fromRow(row), clientName: str(row.client_name) };
  return seesMoney(user) ? view : { ...view, amount: 0 };
}

async function loadOwn(db: D1Database, register: Register, id: number): Promise<Renewal> {
  const row = await db.prepare(`${SELECT} WHERE r.id = ? AND ${ownRows(register)}`).bind(id).first();
  return renewals.fromRow(found(row, `${register.label} not found`));
}

async function viewById(db: D1Database, register: Register, id: number, user: UserRow): Promise<RenewalView> {
  const row = await db.prepare(`${SELECT} WHERE r.id = ? AND ${ownRows(register)}`).bind(id).first();
  return toView(found(row, `${register.label} not found`), user);
}

/** Parses a body for this register. Roles without money access keep the stored amount. */
async function parseFor(c: Context<AppEnv>, register: Register, previous: Renewal | null) {
  const body = await readJson(c);
  const user = c.get("user");
  const base = previous ? (({ id: _id, createdAt: _c, updatedAt: _u, ...rest }) => rest)(previous) : {};
  const money = seesMoney(user) ? {} : { amount: previous?.amount ?? 0, currency: previous?.currency ?? "INR" };
  const input = renewalInput.parse({ ...base, ...body, ...money, ...(register.firm ? { clientId: null, projectId: null } : {}) });
  if (!register.firm) {
    if (input.clientId === null) throw new HttpError(400, "Choose the account this asset belongs to");
    await requireClient(c.env.DB, input.clientId);
    await requireProjectOf(c.env.DB, input.projectId, input.clientId);
  }
  return input;
}

function listRoute(app: Hono<AppEnv>, register: Register) {
  app.get(register.base, async (c) => {
    const where = [ownRows(register)];
    const params: unknown[] = [];
    const kind = c.req.query("kind") ?? "";
    if ((RENEWAL_KINDS as readonly string[]).includes(kind)) {
      where.push("r.kind = ?");
      params.push(kind);
    }
    const clientId = Number(c.req.query("clientId"));
    if (!register.firm && Number.isInteger(clientId) && clientId > 0) {
      where.push("r.client_id = ?");
      params.push(clientId);
    }
    const sql = `${SELECT} WHERE ${where.join(" AND ")} ORDER BY r.status, CASE WHEN r.next_renewal = '' THEN 1 ELSE 0 END, r.next_renewal, r.id DESC LIMIT 1000`;
    const user = c.get("user");
    return c.json((await allRows(c.env.DB, sql, params)).map((row) => toView(row, user)));
  });
}

function writeRoutes(app: Hono<AppEnv>, register: Register) {
  app.post(register.base, async (c) => {
    const db = c.env.DB;
    const input = await parseFor(c, register, null);
    const stamp = nowIso();
    const saved = found(renewals.firstRow(await renewals.insert(db, { ...input, createdAt: stamp, updatedAt: stamp }).run()), "Not saved");
    return c.json(await viewById(db, register, saved.id, c.get("user")), 201);
  });

  app.patch(`${register.base}/:id`, async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const previous = await loadOwn(db, register, id);
    const input = await parseFor(c, register, previous);
    await renewals.update(db, id, { ...input, updatedAt: nowIso() }).run();
    return c.json(await viewById(db, register, id, c.get("user")));
  });

  app.delete(`${register.base}/:id`, async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const previous = await loadOwn(db, register, id);
    await db.batch([renewals.remove(db, id), await audit(c, { action: "record.delete", entity: register.firm ? "subscription" : "renewal", entityId: id, before: previous })]);
    return c.body(null, 204);
  });
}

/** Client assets: "renewed" just rolls the date forward (the client or a rebill pays). */
function assetRenewedRoute(app: Hono<AppEnv>) {
  app.post(`${ASSETS.base}/:id/renewed`, async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const previous = await loadOwn(db, ASSETS, id);
    const input = renewedInput.parse(await readJson(c));
    const nextRenewal = nextRenewalAfter(previous.nextRenewal, previous.cycle, input.date ?? todayIst());
    await renewals.update(db, id, { nextRenewal, updatedAt: nowIso() }).run();
    return c.json(await viewById(db, ASSETS, id, c.get("user")));
  });
}

/** Moves next_renewal from `from` to `to` only if it still reads `from`. True when this call moved it. */
async function rollRenewal(db: D1Database, id: number, from: string, to: string, stamp: string): Promise<boolean> {
  const result = await db.prepare("UPDATE renewals SET next_renewal = ?, updated_at = ? WHERE id = ? AND next_renewal = ?").bind(to, stamp, id, from).run();
  return (result.meta.changes ?? 0) > 0;
}

/** Firm subscriptions: "renewed" rolls the date (once) and books the expense. */
function subscriptionRenewedRoute(app: Hono<AppEnv>) {
  app.post(`${SUBSCRIPTIONS.base}/:id/renewed`, async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const previous = await loadOwn(db, SUBSCRIPTIONS, id);
    const input = subscriptionRenewedInput.parse(await readJson(c));
    const stamp = nowIso();
    const expense: Omit<Expense, "id"> = {
      date: input.date,
      category: expenseCategoryFor(previous.kind),
      vendor: (previous.provider || previous.name).slice(0, 120),
      description: `${previous.name} renewal (${previous.cycle})`.slice(0, 300),
      amountInr: input.amountInr,
      gstInr: 0,
      projectId: null,
      vendorGstin: "",
      vendorInvoiceNo: "",
      itcEligible: false,
      createdAt: stamp,
      updatedAt: stamp,
    };
    const nextRenewal = nextRenewalAfter(previous.nextRenewal, previous.cycle, input.date);
    // Claim the renewal first: a double submit finds the date already rolled and books nothing.
    if (!(await rollRenewal(db, id, previous.nextRenewal, nextRenewal, stamp))) throw new HttpError(409, "This renewal was already recorded. Reload to see the new date.");
    const auditRow = await audit(c, { action: "subscription.renewed", entity: "subscription", entityId: id, before: { nextRenewal: previous.nextRenewal }, after: { nextRenewal, expense } });
    const [inserted] = await db.batch([expenses.insert(db, expense), auditRow]).catch(async (error: unknown) => {
      await rollRenewal(db, id, nextRenewal, previous.nextRenewal, nowIso());
      throw error;
    });
    const saved = expenses.firstRow(inserted);
    return c.json({ subscription: await viewById(db, SUBSCRIPTIONS, id, c.get("user")), expenseId: saved?.id ?? null });
  });
}

export const renewalRoutes = new Hono<AppEnv>();
[ASSETS, SUBSCRIPTIONS].forEach((register) => {
  listRoute(renewalRoutes, register);
  writeRoutes(renewalRoutes, register);
});
assetRenewedRoute(renewalRoutes);
subscriptionRenewedRoute(renewalRoutes);
