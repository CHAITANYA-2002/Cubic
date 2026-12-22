import { Hono } from "hono";
import { z } from "zod";
import { creditableRemaining, creditNoteInput, financialYear, type CreditNote } from "../../shared/billing";
import { formatMoney } from "../../shared/money";
import { invoiceLabel, invoiceTotals, type Invoice } from "../../shared/os";
import type { AppEnv } from "../env";
import { concat } from "../db/sql";
import { invoices } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { nextCreditNoteNumber } from "../os/numbering";
import { required } from "../os/records";
import { loadSettings } from "../os/settings";
import { audit } from "../security/audit";
import { loadLedger, settle } from "./ledger";
import { creditNotes } from "./tables";

function assertCreditable(invoice: Invoice) {
  if (invoice.kind !== "invoice") throw new HttpError(400, "Credit notes are issued against invoices, not quotes.");
  if (!invoice.number || invoice.status === "Draft") throw new HttpError(409, "This invoice is still a draft. Edit it instead.");
  if (invoice.status === "Cancelled") throw new HttpError(409, "This invoice is cancelled; there is nothing left to credit.");
}

/** Mounted behind requireUser + the "invoices" area. */
export const creditNoteRoutes = new Hono<AppEnv>();

/**
 * Numbered {prefix}-CN/26-27/001 from its own counter in the same batch. Tax head, rate, currency, FX
 * and place of supply follow the invoice. The total can never exceed what is left uncredited.
 */
creditNoteRoutes.post("/api/os/invoices/:id/credit-notes", async (c) => {
  const db = c.env.DB;
  const invoice = required(await invoices.byId(db, parseId(c)), "Invoice not found");
  assertCreditable(invoice);
  const input = creditNoteInput.parse(await readJson(c));
  const ledger = await loadLedger(db, invoice.id);
  if (input.full && ledger.creditNotes.length > 0) throw new HttpError(400, "This invoice already has a credit note. List the lines to credit instead.");
  const items = input.full ? invoice.items : input.items;
  const doc = { items, gstMode: invoice.gstMode, gstRate: invoice.gstRate };
  const remaining = creditableRemaining(invoice, ledger.creditNotes);
  if (invoiceTotals(doc).total > remaining + 0.01) throw new HttpError(400, `A credit note cannot exceed what is left on the invoice (${formatMoney(remaining, invoice.currency)}).`);

  const settings = await loadSettings(db);
  const { bump, number } = nextCreditNoteNumber(db, settings.invoicePrefix, input.issueDate);
  const row = {
    number,
    invoiceId: invoice.id,
    clientId: invoice.clientId,
    issueDate: input.issueDate,
    reason: input.reason,
    ...doc,
    currency: invoice.currency,
    fxToInr: invoice.fxToInr,
    placeOfSupply: invoice.placeOfSupply,
    createdBy: c.get("user").id,
    createdAt: new Date().toISOString(),
  };
  const settled = settle(db, invoice, { ...ledger, creditNotes: [...ledger.creditNotes, { ...row, number: "", id: 0 }] }, concat("Fully credited by ", number));
  const results = await db.batch([
    bump,
    creditNotes.insert(db, row),
    settled.statement,
    await audit(c, { action: "credit_note.add", entity: "invoice", entityId: invoice.id, after: { ...row, number: "(next in series)" } }),
    ...(settled.status !== invoice.status ? [await audit(c, { action: "invoice.status", entity: "invoice", entityId: invoice.id, before: { status: invoice.status }, after: { status: settled.status } })] : []),
    ...logActivity(db, "invoice", concat("Credit note ", number, ` issued against ${invoiceLabel(invoice)}`)),
  ]);
  return c.json({ creditNote: creditNotes.firstRow(results[1]), invoice: invoices.firstRow(results[2]) }, 201);
});

const listQuery = z.object({ fy: z.string().regex(/^\d{2}-\d{2}$/).optional() });

export type CreditNoteRow = CreditNote & { invoiceNumber: string; clientName: string };

creditNoteRoutes.get("/api/os/credit-notes", async (c) => {
  const { fy } = listQuery.parse({ fy: c.req.query("fy") || undefined });
  const { results } = await c.env.DB.prepare(
    `SELECT cn.*, i.number AS invoice_number, COALESCE(NULLIF(cl.company, ''), cl.name) AS client_name
       FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id LEFT JOIN clients cl ON cl.id = cn.client_id
      ORDER BY cn.issue_date DESC, cn.id DESC`,
  ).all<Record<string, unknown>>();
  const rows: CreditNoteRow[] = (results ?? [])
    .map((r) => ({ ...creditNotes.fromRow(r), invoiceNumber: String(r.invoice_number ?? ""), clientName: String(r.client_name ?? "") }))
    .filter((r) => !fy || financialYear(r.issueDate) === fy);
  return c.json(rows);
});
