import { Hono } from "hono";
import { billingSettingsInput, businessStateOf, maskForeignAccount, type BillingSettings } from "../../shared/billing";
import { fxInput, type Fx } from "../../shared/money";
import { todayIso } from "../../shared/os";
import { can } from "../../shared/team";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { loadDoc } from "../docs";
import { loadFx } from "../fx";
import { HttpError, readJson } from "../http";
import { loadSettings } from "../os/settings";
import { audit, maskTail } from "../security/audit";

/** The `billing` app doc: GST profile, LUT and the foreign receiving account. */
export const loadBilling = (db: D1Database): Promise<BillingSettings> => loadDoc(db, "billing", billingSettingsInput);

/** Everything an invoice needs to decide its tax: GSTIN, own state, LUT, terms, prefix. */
export type BillingContext = { gstin: string; businessState: string; billing: BillingSettings; paymentTermsDays: number; invoicePrefix: string };

export async function loadBillingContext(db: D1Database): Promise<BillingContext> {
  const [settings, billing] = await Promise.all([loadSettings(db), loadBilling(db)]);
  return { gstin: settings.gstin, businessState: businessStateOf(settings.gstin, billing), billing, paymentTermsDays: settings.paymentTermsDays, invoicePrefix: settings.invoicePrefix };
}

/** The app_docs upsert as a statement, so the change and its audit row commit together. */
const saveDocStatement = (db: D1Database, key: string, data: unknown) =>
  db
    .prepare("INSERT INTO app_docs (key, data, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET data = ?2, updated_at = ?3")
    .bind(key, JSON.stringify(data), new Date().toISOString());

function assertSettingsRole(role: Parameters<typeof can>[0]) {
  if (!can(role, "settings")) throw new HttpError(403, "Only an owner or admin can change billing settings.");
}

const masked = (billing: BillingSettings) => ({ ...billing, foreign: maskForeignAccount(billing.foreign, (value) => maskTail(value)) });

/** True when any field of the foreign receiving account (where export clients wire money) changed. */
const foreignAccountChanged = (before: BillingSettings, next: BillingSettings) =>
  (Object.keys({ ...before.foreign, ...next.foreign }) as Array<keyof BillingSettings["foreign"]>).some((key) => before.foreign[key] !== next.foreign[key]);

/** Mounted behind requireUser + the "invoices" area (GUARDS: /api/os/billing/*, /api/os/fx). */
export const billingSettingsRoutes = new Hono<AppEnv>();

billingSettingsRoutes.get("/api/os/billing/settings", async (c) => {
  const db = c.env.DB;
  const [context, fx] = await Promise.all([loadBillingContext(db), loadFx(db)]);
  return c.json({ billing: context.billing, fx, gstin: context.gstin, businessState: context.businessState, paymentTermsDays: context.paymentTermsDays });
});

billingSettingsRoutes.put("/api/os/billing/settings", async (c) => {
  assertSettingsRole(c.get("user").role);
  const db = c.env.DB;
  const before = await loadBilling(db);
  const next = billingSettingsInput.parse(await readJson(c));
  const rows = [saveDocStatement(db, "billing", next), await audit(c, { action: "billing.update", entity: "billing", before: masked(before), after: masked(next) })];
  // A separate row drives the dashboard's red "payment details changed" banner and the security alert.
  const paymentRow = foreignAccountChanged(before, next)
    ? [await audit(c, { action: "billing.payment_details", entity: "billing", before: masked(before).foreign, after: masked(next).foreign })]
    : [];
  await db.batch([...rows, ...paymentRow]);
  return c.json(next);
});

billingSettingsRoutes.get("/api/os/fx", async (c) => c.json(await loadFx(c.env.DB)));

billingSettingsRoutes.put("/api/os/fx", async (c) => {
  assertSettingsRole(c.get("user").role);
  const db = c.env.DB;
  const before = await loadFx(db);
  const parsed = fxInput.parse(await readJson(c));
  const changed = parsed.USD !== before.USD || parsed.GBP !== before.GBP || parsed.EUR !== before.EUR;
  const next: Fx = { ...parsed, updatedAt: changed ? todayIso() : before.updatedAt };
  await db.batch([saveDocStatement(db, "fx", next), await audit(c, { action: "billing.update", entity: "fx", before, after: next })]);
  return c.json(next);
});
