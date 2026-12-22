import { Hono, type Context } from "hono";
import { z } from "zod";
import { financialYear, paymentInput, paymentPatchInput, tdsRegister, type Payment, type PaymentInput } from "../../shared/billing";
import { formatMoney } from "../../shared/money";
import { invoiceLabel, type Invoice } from "../../shared/os";
import { seesEverything } from "../../shared/team";
import type { AppEnv } from "../env";
import { invoices } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { required } from "../os/records";
import { audit } from "../security/audit";
import { balanceOf, loadLedger, settle, type Ledger } from "./ledger";
import { payments } from "./tables";

/** Insert a payment and recompute the invoice status in one batch, with an audit row. Returns the invoice. */
export async function recordPayment(c: Context<AppEnv>, invoice: Invoice, ledger: Ledger, input: PaymentInput): Promise<{ invoice: Invoice; payment: Payment }> {
  const db = c.env.DB;
  if (invoice.kind !== "invoice") throw new HttpError(400, "Payments are recorded against invoices, not quotes.");
  if (invoice.status === "Draft" || invoice.status === "Cancelled") throw new HttpError(409, `A ${invoice.status.toLowerCase()} invoice cannot take payments.`);
  const { balance } = balanceOf(invoice, ledger);
  if (input.amount + input.tds > balance + 0.01) throw new HttpError(400, `That is more than the balance due (${formatMoney(balance, invoice.currency)}).`);

  const user = c.get("user");
  const row: Omit<Payment, "id"> = {
    ...input,
    // INR invoices are credited in INR; a foreign payment's INR figure comes from the bank advice.
    inrReceived: input.inrReceived || (invoice.currency === "INR" ? input.amount : 0),
    invoiceId: invoice.id,
    clientId: invoice.clientId,
    createdBy: user.id,
    createdAt: new Date().toISOString(),
  };
  const settled = settle(db, invoice, { ...ledger, payments: [...ledger.payments, { ...row, id: 0 }] });
  const label = `Payment received: ${invoiceLabel(invoice)} (${formatMoney(input.amount, invoice.currency)}${input.tds ? ` + TDS ${formatMoney(input.tds, invoice.currency)}` : ""})`;
  const statusChanged = settled.status !== invoice.status;
  const results = await db.batch([
    payments.insert(db, row),
    settled.statement,
    await audit(c, { action: "payment.add", entity: "invoice", entityId: invoice.id, after: row }),
    ...(statusChanged ? [await audit(c, { action: "invoice.status", entity: "invoice", entityId: invoice.id, before: { status: invoice.status }, after: { status: settled.status } })] : []),
    ...logActivity(db, "payment", label),
  ]);
  return { payment: required(payments.firstRow(results[0])), invoice: required(invoices.firstRow(results[1])) };
}

/** Mounted behind requireUser + the "invoices" area (GUARDS: /api/os/invoices/*, /api/os/payments*). */
export const paymentRoutes = new Hono<AppEnv>();

paymentRoutes.get("/api/os/invoices/:id/payments", async (c) => {
  const invoice = required(await invoices.byId(c.env.DB, parseId(c)), "Invoice not found");
  const ledger = await loadLedger(c.env.DB, invoice.id);
  return c.json({ ...ledger, balance: balanceOf(invoice, ledger) });
});

paymentRoutes.post("/api/os/invoices/:id/payments", async (c) => {
  const db = c.env.DB;
  const invoice = required(await invoices.byId(db, parseId(c)), "Invoice not found");
  const input = paymentInput.parse(await readJson(c));
  const result = await recordPayment(c, invoice, await loadLedger(db, invoice.id), input);
  return c.json(result, 201);
});

paymentRoutes.patch("/api/os/payments/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const before = required(await payments.byId(db, id), "Payment not found");
  const change = paymentPatchInput.parse(await readJson(c));
  const [saved] = await db.batch([payments.update(db, id, change), await audit(c, { action: "payment.update", entity: "payment", entityId: id, before, after: change })]);
  return c.json(payments.firstRow(saved));
});

paymentRoutes.delete("/api/os/payments/:id", async (c) => {
  if (!seesEverything(c.get("user").role)) throw new HttpError(403, "Only an owner or admin can delete a payment.");
  const db = c.env.DB;
  const id = parseId(c);
  const payment = required(await payments.byId(db, id), "Payment not found");
  const invoice = required(await invoices.byId(db, payment.invoiceId), "Invoice not found");
  const ledger = await loadLedger(db, invoice.id);
  const settled = settle(db, invoice, { ...ledger, payments: ledger.payments.filter((p) => p.id !== id) });
  await db.batch([
    payments.remove(db, id),
    settled.statement,
    await audit(c, { action: "payment.delete", entity: "invoice", entityId: invoice.id, before: payment }),
    ...(settled.status !== invoice.status ? [await audit(c, { action: "invoice.status", entity: "invoice", entityId: invoice.id, before: { status: invoice.status }, after: { status: settled.status } })] : []),
    ...logActivity(db, "payment", `Payment deleted: ${invoiceLabel(invoice)} (${formatMoney(payment.amount, invoice.currency)})`),
  ]);
  return c.body(null, 204);
});

const registerQuery = z.object({
  fy: z.string().regex(/^\d{2}-\d{2}$/).optional(),
  clientId: z.coerce.number().int().positive().optional(),
});

type RegisterRow = Payment & { invoiceNumber: string; currency: Invoice["currency"]; fxToInr: number; clientName: string };

/** Collections plus the TDS register by FY quarter and client. */
paymentRoutes.get("/api/os/payments", async (c) => {
  const query = registerQuery.parse({ fy: c.req.query("fy") || undefined, clientId: c.req.query("clientId") || undefined });
  const where = query.clientId ? "WHERE p.client_id = ?" : "";
  const { results } = await c.env.DB.prepare(
    `SELECT p.*, i.number AS invoice_number, i.currency AS invoice_currency, i.fx_to_inr AS invoice_fx, COALESCE(NULLIF(c.company, ''), c.name) AS client_name
       FROM payments p JOIN invoices i ON i.id = p.invoice_id LEFT JOIN clients c ON c.id = p.client_id ${where}
      ORDER BY p.date DESC, p.id DESC`,
  )
    .bind(...(query.clientId ? [query.clientId] : []))
    .all<Record<string, unknown>>();
  const rows: RegisterRow[] = (results ?? [])
    .map((r) => ({ ...payments.fromRow(r), invoiceNumber: String(r.invoice_number ?? ""), currency: String(r.invoice_currency ?? "INR") as Invoice["currency"], fxToInr: Number(r.invoice_fx ?? 1), clientName: String(r.client_name ?? "") }))
    .filter((r) => !query.fy || financialYear(r.date) === query.fy);
  return c.json({ payments: rows, tds: tdsRegister(rows) });
});
