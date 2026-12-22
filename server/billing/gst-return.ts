import { Hono } from "hono";
import { periodRange } from "../../shared/billing";
import { gstr1Rows, type GstCreditNote, type GstInvoice } from "../../shared/billing-gst";
import type { AppEnv } from "../env";
import { creditNotes } from "./tables";
import { invoices } from "../db/tables";
import { HttpError } from "../http";
import { loadBillingContext } from "./settings";

type Party = Pick<GstInvoice, "clientName" | "clientGstin" | "clientState" | "clientCountry">;

const partyOf = (r: Record<string, unknown>): Party => ({
  clientName: String(r.client_name ?? ""),
  clientGstin: String(r.client_gstin ?? "").toUpperCase(),
  clientState: String(r.client_state ?? ""),
  clientCountry: String(r.client_country ?? "IN"),
});

const CLIENT_COLUMNS = "COALESCE(NULLIF(cl.company, ''), cl.name) AS client_name, cl.gstin AS client_gstin, cl.state_code AS client_state, cl.country AS client_country";

/**
 * Issued invoices that belong in the return. One cancelled by credit (a credit note against it) was
 * issued and stays reported; its credit note reverses it in cdnr/cdnur, so the pair nets to zero.
 */
const REPORTED = `(i.status NOT IN ('Draft', 'Cancelled') OR (i.status = 'Cancelled' AND EXISTS (SELECT 1 FROM credit_notes x WHERE x.invoice_id = i.id)))`;

/** Mounted behind requireUser + the "invoices" area. Only meaningful once a GSTIN is set. */
export const gstReturnRoutes = new Hono<AppEnv>();

/** GSTR-1 sections (b2b, b2cl, b2cs, exp, cdnr, cdnur, hsn) and a 3B summary for a month or FY quarter. */
gstReturnRoutes.get("/api/os/billing/gst-return", async (c) => {
  const db = c.env.DB;
  const ctx = await loadBillingContext(db);
  if (!ctx.gstin) throw new HttpError(400, "Set your GSTIN in Settings first. The GST return pack is only for registered businesses.");
  const period = c.req.query("period") ?? "";
  const range = periodRange(period);
  if (!range) throw new HttpError(400, "Use a period like 2026-12 or FY26-27-Q3.");

  const [invoiceRows, creditRows, expenseRows] = await Promise.all([
    db
      .prepare(`SELECT i.*, ${CLIENT_COLUMNS} FROM invoices i LEFT JOIN clients cl ON cl.id = i.client_id
                 WHERE i.kind = 'invoice' AND ${REPORTED} AND i.issue_date BETWEEN ? AND ? ORDER BY i.issue_date, i.id`)
      .bind(range.from, range.to)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT cn.*, ${CLIENT_COLUMNS} FROM credit_notes cn LEFT JOIN clients cl ON cl.id = cn.client_id
                 WHERE cn.issue_date BETWEEN ? AND ? ORDER BY cn.issue_date, cn.id`)
      .bind(range.from, range.to)
      .all<Record<string, unknown>>(),
    db.prepare("SELECT gst_inr, itc_eligible FROM expenses WHERE date BETWEEN ? AND ?").bind(range.from, range.to).all<{ gst_inr: number; itc_eligible: number }>(),
  ]);
  const gstInvoices: GstInvoice[] = (invoiceRows.results ?? []).map((r) => ({ ...invoices.fromRow(r), ...partyOf(r) }));
  const gstCredits: GstCreditNote[] = (creditRows.results ?? []).map((r) => ({ ...creditNotes.fromRow(r), ...partyOf(r) }));
  const expenses = (expenseRows.results ?? []).map((r) => ({ gstInr: Number(r.gst_inr ?? 0), itcEligible: Boolean(r.itc_eligible) }));
  return c.json({ period, ...range, gstin: ctx.gstin, ...gstr1Rows({ invoices: gstInvoices, creditNotes: gstCredits, expenses, businessState: ctx.businessState }) });
});
