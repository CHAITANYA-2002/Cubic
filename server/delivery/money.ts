import { Hono } from "hono";
import { deliverySettingsInput, projectMoney, type DeliverySettings } from "../../shared/delivery";
import { rateFor, type BillingCurrency, type Fx } from "../../shared/money";
import { invoiceTotals, type Project } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { invoices } from "../db/tables";
import { loadDoc, saveDoc } from "../docs";
import { loadFx } from "../fx";
import { HttpError, readJson } from "../http";
import { assertAdmin } from "../crm/access";
import { audit } from "../security/audit";
import { canMoney, projectParam } from "./common";

/** The project money strip and the owner's internal hourly cost. Money roles only. */
export const moneyRoutes = new Hono<AppEnv>();

export const loadDeliverySettings = (db: D1Database): Promise<DeliverySettings> => loadDoc(db, "delivery", deliverySettingsInput);

/** INR per unit, or 0 when the rate is not set: the strip then shows no INR figures. */
function currentRate(fx: Fx, currency: BillingCurrency): number {
  try {
    return rateFor(fx, currency);
  } catch {
    return 0;
  }
}

const sum = async (db: D1Database, sql: string, id: number) => Number((await db.prepare(sql).bind(id).first<{ total: number }>())?.total ?? 0);

/** Invoiced and collected, in the project's currency. Invoices in another currency go through INR. */
async function billed(db: D1Database, project: Project, projectRate: number) {
  const rows = await invoices.all(db, "project_id = ? AND kind = 'invoice' AND status NOT IN ('Draft', 'Cancelled')", [project.id]);
  const convert = (amount: number, currency: string, fxToInr: number) =>
    currency === project.currency ? amount : projectRate > 0 ? (amount * fxToInr) / projectRate : 0;
  const invoiced = rows.reduce((total, inv) => total + convert(invoiceTotals(inv).total, inv.currency, inv.fxToInr), 0);
  const paid = await db
    .prepare("SELECT p.amount + p.tds AS settled, i.currency, i.fx_to_inr FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE i.project_id = ?")
    .bind(project.id)
    .all<{ settled: number; currency: string; fx_to_inr: number }>();
  const collected = (paid.results ?? []).reduce((total, row) => total + convert(Number(row.settled), row.currency, Number(row.fx_to_inr)), 0);
  return { invoiced, collected };
}

moneyRoutes.get("/api/os/projects/:id/money", async (c) => {
  if (!canMoney(c.get("user"))) throw new HttpError(403, "Your role cannot see project money.");
  const db = c.env.DB;
  const project = await projectParam(c);
  const [fx, settings] = await Promise.all([loadFx(db), loadDeliverySettings(db)]);
  const fxToInr = currentRate(fx, project.currency);
  // Approval already raised the budget, so the original contract is the budget minus approved changes.
  const approvedChanges = await sum(db, "SELECT COALESCE(SUM(amount), 0) AS total FROM change_requests WHERE project_id = ? AND status = 'Approved'", project.id);
  const [money, expensesInr, minutes] = await Promise.all([
    billed(db, project, fxToInr),
    sum(db, "SELECT COALESCE(SUM(amount_inr), 0) AS total FROM expenses WHERE project_id = ?", project.id),
    sum(db, "SELECT COALESCE(SUM(minutes), 0) AS total FROM time_entries WHERE project_id = ?", project.id),
  ]);
  return c.json(
    projectMoney({
      currency: project.currency,
      fxToInr,
      budget: Math.max(0, project.budgetInr - approvedChanges),
      approvedChanges,
      invoiced: money.invoiced,
      collected: money.collected,
      expensesInr,
      minutes,
      estimatedHours: project.estimatedHours,
      hourlyCostInr: settings.ownerHourlyCostInr,
    }),
  );
});

moneyRoutes.get("/api/os/projects/settings", async (c) => {
  if (!canMoney(c.get("user"))) throw new HttpError(403, "Your role cannot see delivery costs.");
  return c.json(await loadDeliverySettings(c.env.DB));
});

moneyRoutes.put("/api/os/projects/settings", async (c) => {
  const user = c.get("user");
  assertAdmin(user);
  if (!canMoney(user)) throw new HttpError(403, "Your role cannot change delivery costs.");
  const db = c.env.DB;
  const before = await loadDeliverySettings(db);
  const next = deliverySettingsInput.parse(await readJson(c));
  await saveDoc(db, "delivery", next);
  await (await audit(c, { action: "settings.update", entity: "delivery", before, after: next })).run();
  return c.json(next);
});
