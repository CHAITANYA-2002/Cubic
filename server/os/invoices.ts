import { Hono, type Context } from "hono";
import { z } from "zod";
import { canTransition, invoiceTaxError, placeOfSupply } from "../../shared/billing";
import { invoiceInput, invoiceLabel, todayIso, type Client, type Invoice, type InvoiceInput } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { concat, type RawSql } from "../db/sql";
import { clients, invoices } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { loadFx, serverRateFor } from "../fx";
import { audit } from "../security/audit";
import { loadLedger, balanceOf } from "../billing/ledger";
import { assertMilestoneFree } from "../billing/milestone";
import { recordPayment } from "../billing/payments";
import { decideQuote } from "../billing/quotes";
import { loadBillingContext, type BillingContext } from "../billing/settings";
import { logActivity } from "./activity";
import { needsNumber, nextNumber } from "./numbering";
import { now, required } from "./records";

/**
 * Invoices and quotes. Status moves follow canTransition (shared/billing.ts): nothing goes back to Draft,
 * Cancelled/Declined/Accepted/Paid are final, and an issued document only takes notes and legal moves.
 */
export const invoiceRoutes = new Hono<AppEnv>();

type Snapshot = Pick<Invoice, "fxToInr" | "placeOfSupply" | "lutArn">;

async function requireClient(db: D1Database, id: number): Promise<Client> {
  const client = await clients.byId(db, id);
  if (!client) throw new HttpError(400, "Choose an existing client");
  return client;
}

async function assertRefs(db: D1Database, input: InvoiceInput, exceptId: number | null) {
  if (input.dealId && !(await db.prepare("SELECT 1 AS ok FROM deals WHERE id = ?").bind(input.dealId).first())) throw new HttpError(400, "That deal no longer exists.");
  if (input.milestoneId) await assertMilestoneFree(db, input.projectId, input.milestoneId, exceptId);
}

/** Where the FX rate comes from: the request body itself, else the stored draft rate (if it may be kept). */
type RateSource = { given: number | undefined; kept: number | undefined };

/** The rate this request's body sets. 1 is the "not yet snapshotted" value, so it counts as none. */
function givenRate(body: Record<string, unknown>): number | undefined {
  if (body.fxToInr === undefined) return undefined;
  const rate = invoiceInput.shape.fxToInr.parse(body.fxToInr);
  return rate !== 1 ? rate : undefined;
}

/**
 * A saved draft keeps its rate only while its currency is unchanged and it is not being issued: issuing
 * snapshots today's rate from the fx doc unless the request itself gives one.
 */
const keptRate = (previous: Invoice, input: InvoiceInput, issuing: boolean): number | undefined =>
  !issuing && previous.currency === input.currency && previous.fxToInr !== 1 ? previous.fxToInr : undefined;

async function fxRate(db: D1Database, currency: InvoiceInput["currency"], source: RateSource): Promise<number> {
  if (currency === "INR") return 1;
  return source.given ?? source.kept ?? serverRateFor(await loadFx(db), currency);
}

/** Tax checks plus the snapshots taken on save: FX rate, place of supply, LUT ARN. */
async function snapshot(db: D1Database, input: InvoiceInput, client: Client, ctx: BillingContext, issuing: boolean, rate: RateSource): Promise<Snapshot> {
  const issueDate = input.issueDate || todayIso();
  const error = invoiceTaxError({ kind: input.kind, currency: input.currency, gstMode: input.gstMode, issueDate, gstin: ctx.gstin, lutArn: ctx.billing.lutArn, lutFy: ctx.billing.lutFy });
  if (error) throw new HttpError(400, error);
  const fxToInr = await fxRate(db, input.currency, rate);
  return {
    fxToInr,
    placeOfSupply: input.placeOfSupply || placeOfSupply({ clientCountry: client.country, clientState: client.stateCode }),
    lutArn: issuing && input.kind === "invoice" && input.gstMode === "export_lut" ? ctx.billing.lutArn : "",
  };
}

const statusAudit = (c: Context<AppEnv>, id: number, from: Invoice["status"] | null, to: Invoice["status"], extra: Record<string, unknown> = {}) =>
  audit(c, { action: "invoice.status", entity: "invoice", entityId: id, before: from ? { status: from } : undefined, after: { status: to, ...extra } });

const kindLabel = (kind: Invoice["kind"]) => (kind === "quote" ? "Quote" : "Invoice");

invoiceRoutes.post("/api/os/invoices", async (c) => {
  const db = c.env.DB;
  const body = await readJson(c);
  const input = invoiceInput.parse(body);
  if (!canTransition(input.kind, "Draft", input.status)) throw new HttpError(400, "A new document starts as Draft or Sent.");
  const client = await requireClient(db, input.clientId);
  await assertRefs(db, input, null);
  const ctx = await loadBillingContext(db);
  const issuing = input.status === "Sent";
  const stamp = now();
  const base: Omit<Invoice, "id"> = { ...input, ...(await snapshot(db, input, client, ctx, issuing, { given: givenRate(body), kept: undefined })), number: "", decidedAt: "", decidedBy: "", cancelReason: "", createdAt: stamp, updatedAt: stamp };

  const numbering = needsNumber(base) ? nextNumber(db, ctx.invoicePrefix, input.kind, input.issueDate) : null;
  const number: string | RawSql = numbering?.number ?? "";
  const statements: D1PreparedStatement[] = [
    ...(numbering ? [numbering.bump] : []),
    invoices.insert(db, { ...base, number }),
    ...logActivity(db, "invoice", numbering ? concat(`${kindLabel(input.kind)} `, number, " created") : `${kindLabel(input.kind)} draft created`),
  ];
  const results = await db.batch(statements);
  const saved = required(invoices.firstRow(results[numbering ? 1 : 0]));
  if (issuing) await (await statusAudit(c, saved.id, null, "Sent", { number: saved.number })).run();
  return c.json(saved, 201);
});

invoiceRoutes.patch("/api/os/invoices/:id", async (c) => {
  const previous = required(await invoices.byId(c.env.DB, parseId(c)));
  const body = await readJson(c);
  return c.json(previous.status === "Draft" ? await saveDraft(c, previous, body) : await changeIssued(c, previous, body));
});

/** A draft takes the whole body; Draft → Sent numbers it and snapshots FX (today's rate), place of supply and the LUT. */
async function saveDraft(c: Context<AppEnv>, previous: Invoice, body: Record<string, unknown>): Promise<Invoice> {
  const db = c.env.DB;
  const defined = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));
  const input = invoiceInput.parse({ ...previous, ...defined, kind: previous.kind });
  if (!canTransition(previous.kind, "Draft", input.status)) throw new HttpError(409, `A draft can only be issued (Draft → Sent), not moved to ${input.status}.`);
  const client = await requireClient(db, input.clientId);
  await assertRefs(db, input, previous.id);
  const ctx = await loadBillingContext(db);
  const issuing = input.status === "Sent";
  const next: Omit<Invoice, "id"> = { ...previous, ...input, ...(await snapshot(db, input, client, ctx, issuing, { given: givenRate(defined), kept: keptRate(previous, input, issuing) })), cancelReason: "", updatedAt: now() };
  const numbering = needsNumber(next) ? nextNumber(db, ctx.invoicePrefix, next.kind, next.issueDate) : null;
  const number: string | RawSql = numbering?.number ?? next.number;
  const issued = issuing ? [await statusAudit(c, previous.id, "Draft", "Sent"), ...logActivity(db, "invoice", concat(`${kindLabel(next.kind)} `, number, " issued"))] : [];
  const results = await db.batch([...(numbering ? [numbering.bump] : []), invoices.update(db, previous.id, { ...next, number }), ...issued]);
  return required(invoices.firstRow(results[numbering ? 1 : 0]));
}

const notesField = z.string().trim().max(2000);
const cancelReasonField = z.string({ required_error: "Give a reason for cancelling" }).trim().min(3, "Give a reason for cancelling").max(300);
const paidDateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);

function moveError(previous: Invoice, to: Invoice["status"], hasPayments: boolean): string {
  if (to === "Draft") return "An issued document cannot go back to Draft. Cancel it and issue a new one, or use a credit note.";
  if (to === "Cancelled" && hasPayments) return "This invoice has payments. Issue a credit note instead of cancelling.";
  if (to === "Part-paid") return "Record a payment to mark an invoice part-paid.";
  return `Not allowed: ${previous.status} → ${to}.`;
}

/** Issued: notes, plus the legal moves only. The client has already seen the document. */
async function changeIssued(c: Context<AppEnv>, previous: Invoice, body: Record<string, unknown>): Promise<Invoice> {
  const db = c.env.DB;
  const status = invoiceInput.shape.status.parse(body.status ?? previous.status);
  const notes = body.notes === undefined ? previous.notes : notesField.parse(body.notes);
  const ledger = await loadLedger(db, previous.id);
  const hasPayments = ledger.payments.length > 0;
  if (!canTransition(previous.kind, previous.status, status, { hasPayments })) throw new HttpError(409, moveError(previous, status, hasPayments));

  const withNotes = notes === previous.notes ? previous : required(invoices.firstRow(await invoices.update(db, previous.id, { notes, updatedAt: now() }).run()));
  if (status === previous.status) return withNotes;
  const user = c.get("user");
  if (status === "Accepted" || status === "Declined") return decideQuote(c, withNotes, status, { user, name: user.name }, "");
  if (status === "Paid") {
    const { balance } = balanceOf(withNotes, ledger);
    if (balance <= 0) throw new HttpError(409, "Nothing is due on this invoice.");
    const date = paidDateField.parse(body.paidDate) ?? todayIso();
    const input = { date, amount: balance, tds: 0, method: "" as const, reference: "", inrReceived: 0, bankChargesInr: 0, firaRef: "", tdsCertificate: false, notes: "Marked paid for the balance due" };
    return (await recordPayment(c, withNotes, ledger, input)).invoice;
  }
  // Cancelled: only reachable from Sent with no payments (canTransition).
  const cancelReason = cancelReasonField.parse(body.cancelReason);
  const [saved] = await db.batch([
    invoices.update(db, previous.id, { status, cancelReason, updatedAt: now() }),
    await statusAudit(c, previous.id, previous.status, status, { cancelReason }),
    ...logActivity(db, "invoice", `${kindLabel(previous.kind)} ${invoiceLabel(previous)} cancelled: ${cancelReason}`),
  ]);
  return required(invoices.firstRow(saved));
}
