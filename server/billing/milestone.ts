import { Hono } from "hono";
import { invoiceTaxError, milestoneInvoiceDraft, milestoneInvoiceInput } from "../../shared/billing";
import { invoiceLabel, todayIso, type Invoice } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { clients, invoices, projects } from "../db/tables";
import { HttpError, readJson } from "../http";
import { loadFx, serverRateFor } from "../fx";
import { logActivity } from "../os/activity";
import { now, required } from "../os/records";
import { loadBillingContext } from "./settings";

/**
 * One live invoice per milestone. The unique index invoices_one_per_milestone backs this up; the
 * pre-check turns a clash into a readable 409 naming the existing invoice.
 */
export async function assertMilestoneFree(db: D1Database, projectId: number | null, milestoneId: string, exceptId: number | null): Promise<void> {
  if (!projectId) throw new HttpError(400, "A milestone invoice needs its project.");
  const row = await db
    .prepare("SELECT id, number FROM invoices WHERE kind = 'invoice' AND project_id = ? AND milestone_id = ? AND status <> 'Cancelled' AND id <> ? LIMIT 1")
    .bind(projectId, milestoneId, exceptId ?? 0)
    .first<{ id: number; number: string }>();
  if (row) throw new HttpError(409, `This milestone is already invoiced (${invoiceLabel(row)}).`);
}

/**
 * The milestone draft is built here, so the invoice form's "state unknown" warning never shows. A
 * registered business must know an Indian client's state to pick CGST+SGST or IGST; a blank state would
 * silently fall back to CGST+SGST. Accounts migrated without a GSTIN (foreign ones included) land here.
 */
function assertTaxHeadKnown(gstin: string, client: { country: string; stateCode: string }): void {
  const domestic = !client.country || client.country === "IN";
  if (gstin && domestic && !client.stateCode) {
    throw new HttpError(400, "Set this account's state first (or its country, if the client is outside India), so the invoice gets the right GST head.");
  }
}

/** Mounted behind requireUser + the "invoices" area. */
export const milestoneRoutes = new Hono<AppEnv>();

/** Creates the Draft: GST head derived, currency from the project, due date from payment terms. */
milestoneRoutes.post("/api/os/invoices/from-milestone", async (c) => {
  const db = c.env.DB;
  const { projectId, milestoneId } = milestoneInvoiceInput.parse(await readJson(c));
  const project = required(await projects.byId(db, projectId), "Project not found");
  const milestone = project.milestones.find((m) => m.id === milestoneId);
  if (!milestone) throw new HttpError(404, "Milestone not found");
  if (milestone.amountInr <= 0) throw new HttpError(400, "Give the milestone an amount before invoicing it.");
  await assertMilestoneFree(db, project.id, milestone.id, null);
  const [client, ctx] = await Promise.all([clients.byId(db, project.clientId), loadBillingContext(db)]);
  if (!client) throw new HttpError(400, "The project's client no longer exists.");
  assertTaxHeadKnown(ctx.gstin, client);

  const draft = milestoneInvoiceDraft({
    project,
    milestone,
    client: { country: client.country, stateCode: client.stateCode },
    gstin: ctx.gstin,
    paymentTermsDays: ctx.paymentTermsDays,
    billing: ctx.billing,
    issueDate: todayIso(),
  });
  const taxError = invoiceTaxError({ ...draft, gstin: ctx.gstin, lutArn: ctx.billing.lutArn, lutFy: ctx.billing.lutFy });
  if (taxError) throw new HttpError(400, taxError);
  const fxToInr = draft.currency === "INR" ? 1 : serverRateFor(await loadFx(db), draft.currency);
  const stamp = now();
  const row: Omit<Invoice, "id"> = { ...draft, fxToInr, number: "", lutArn: "", decidedAt: "", decidedBy: "", createdAt: stamp, updatedAt: stamp };
  const [inserted] = await db.batch([invoices.insert(db, row), ...logActivity(db, "invoice", `Invoice draft created for milestone "${milestone.title}" (${project.name})`)]);
  return c.json(required(invoices.firstRow(inserted)), 201);
});
