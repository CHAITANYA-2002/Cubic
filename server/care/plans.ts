import { Hono } from "hono";
import { carePlanInput, careReport, type CarePlan, type CarePlansResponse, type CarePlanView } from "../../shared/care";
import { BILLING_CURRENCIES, rateFor, type BillingCurrency, type Fx } from "../../shared/money";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import type { AppEnv } from "../env";
import { loadFx } from "../fx";
import { HttpError, parseId, readJson } from "../http";
import { assertAdmin } from "../crm/access";
import { audit } from "../security/audit";
import { allRows, found, monthParam, nowIso, requireClient, requireProjectOf, seesMoney, str, todayIst } from "./common";
import { carePlans, tickets } from "./tables";

/** Care plans (retainers): /api/os/care-plans. Reading needs "care"; changing a plan is owner/admin. */
export const planRoutes = new Hono<AppEnv>();

const SELECT = "SELECT p.*, c.name AS client_name FROM care_plans p LEFT JOIN clients c ON c.id = p.client_id";

/** Delivery sees the plan's service terms but not its price or invoice link. */
function toView(row: Record<string, unknown>, user: UserRow): CarePlanView {
  const plan = carePlans.fromRow(row);
  const view = { ...plan, clientName: str(row.client_name) };
  return seesMoney(user) ? view : { ...view, monthlyAmount: 0, recurringInvoiceId: null };
}

/** Monthly recurring revenue of active plans in INR at today's rates; unset rates are reported, not guessed. */
function monthlyRecurring(plans: CarePlan[], fx: Fx): { inr: number; missingRates: string[] } {
  const missing = new Set<string>();
  const inr = plans
    .filter((plan) => plan.status === "Active")
    .reduce((sum, plan) => {
      const currency = (BILLING_CURRENCIES as readonly string[]).includes(plan.currency) ? (plan.currency as BillingCurrency) : "INR";
      try {
        return sum + plan.monthlyAmount * rateFor(fx, currency);
      } catch {
        missing.add(currency);
        return sum;
      }
    }, 0);
  return { inr: Math.round(inr), missingRates: Array.from(missing) };
}

async function assertInvoiceOf(db: D1Database, invoiceId: number | null, clientId: number): Promise<void> {
  if (invoiceId === null) return;
  const row = await db.prepare("SELECT client_id, kind FROM invoices WHERE id = ?").bind(invoiceId).first<{ client_id: number; kind: string }>();
  if (!row || row.kind !== "invoice") throw new HttpError(400, "Link an existing invoice, not a quote");
  if (Number(row.client_id) !== clientId) throw new HttpError(400, "That invoice belongs to another account");
}

async function validateLinks(db: D1Database, input: { clientId: number; projectId: number | null; recurringInvoiceId: number | null }) {
  await requireClient(db, input.clientId);
  await requireProjectOf(db, input.projectId, input.clientId);
  await assertInvoiceOf(db, input.recurringInvoiceId, input.clientId);
}

async function viewById(db: D1Database, id: number, user: UserRow): Promise<CarePlanView> {
  const row = await db.prepare(`${SELECT} WHERE p.id = ?`).bind(id).first();
  return toView(found(row, "Care plan not found"), user);
}

planRoutes.get("/api/os/care-plans", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const clientId = Number(c.req.query("clientId"));
  const filtered = Number.isInteger(clientId) && clientId > 0;
  const rows = await allRows(db, `${SELECT}${filtered ? " WHERE p.client_id = ?" : ""} ORDER BY p.id DESC`, filtered ? [clientId] : []);
  const mrr = seesMoney(user) ? monthlyRecurring(rows.map(carePlans.fromRow), await loadFx(db)) : null;
  const body: CarePlansResponse = { plans: rows.map((row) => toView(row, user)), mrr };
  return c.json(body);
});

planRoutes.post("/api/os/care-plans", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  assertAdmin(user);
  const input = carePlanInput.parse(await readJson(c));
  await validateLinks(db, input);
  const stamp = nowIso();
  const [inserted] = await db.batch([carePlans.insert(db, { ...input, createdAt: stamp, updatedAt: stamp })]);
  const saved = found(carePlans.firstRow(inserted), "Care plan not saved");
  await (await audit(c, { action: "care_plan.create", entity: "care_plan", entityId: saved.id, after: saved })).run();
  return c.json(await viewById(db, saved.id, user), 201);
});

planRoutes.patch("/api/os/care-plans/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  assertAdmin(user);
  const id = parseId(c);
  const previous = found(await carePlans.byId(db, id), "Care plan not found");
  const { id: _id, createdAt: _created, updatedAt: _updated, ...current } = previous;
  const input = carePlanInput.parse({ ...current, ...(await readJson(c)) });
  await validateLinks(db, input);
  const after = { ...input, updatedAt: nowIso() };
  await db.batch([carePlans.update(db, id, after), await audit(c, { action: "care_plan.update", entity: "care_plan", entityId: id, before: previous, after })]);
  return c.json(await viewById(db, id, user));
});

planRoutes.delete("/api/os/care-plans/:id", async (c) => {
  const db = c.env.DB;
  assertAdmin(c.get("user"));
  const id = parseId(c);
  const previous = found(await carePlans.byId(db, id), "Care plan not found");
  await db.batch([
    db.prepare("UPDATE tickets SET care_plan_id = NULL WHERE care_plan_id = ?").bind(id),
    carePlans.remove(db, id),
    await audit(c, { action: "record.delete", entity: "care_plan", entityId: id, before: previous }),
  ]);
  return c.body(null, 204);
});

/** Monthly care report: tickets on this plan (or the account's unplanned tickets) opened in the month. */
planRoutes.get("/api/os/care-plans/:id/report", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const plan = found(await carePlans.byId(db, id), "Care plan not found");
  const month = monthParam(c.req.query("month"), todayIst().slice(0, 7));
  const rows = await tickets.all(db, "care_plan_id = ? OR (care_plan_id IS NULL AND client_id = ?)", [id, plan.clientId]);
  return c.json(careReport(plan, rows, month, nowIso()));
});
