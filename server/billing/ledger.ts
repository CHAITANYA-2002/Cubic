import { deriveInvoiceStatus, invoiceBalance, type Balance, type CreditNote, type Payment } from "../../shared/billing";
import type { Invoice } from "../../shared/os";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import type { RawSql } from "../db/sql";
import { invoices } from "../db/tables";
import { creditNotes, payments } from "./tables";

export type Ledger = { payments: Payment[]; creditNotes: CreditNote[] };

/** Payments and credit notes of one invoice, oldest first. */
export async function loadLedger(db: D1Database, invoiceId: number): Promise<Ledger> {
  const [paymentRows, creditRows] = await Promise.all([payments.all(db, "invoice_id = ?", [invoiceId]), creditNotes.all(db, "invoice_id = ?", [invoiceId])]);
  return { payments: paymentRows.reverse(), creditNotes: creditRows.reverse() };
}

export const balanceOf = (invoice: Invoice, ledger: Ledger): Balance => invoiceBalance(invoice, ledger.payments, ledger.creditNotes);

const lastPaymentDate = (rows: ReadonlyArray<Pick<Payment, "date">>) => rows.reduce((max, row) => (row.date > max ? row.date : max), "");

export type Settlement = { status: Invoice["status"]; balance: Balance; statement: D1PreparedStatement };

/**
 * The invoice update after its ledger changed: status derived from the balance, paid date = the last
 * payment date. A full credit with no money received cancels the invoice by credit.
 */
export function settle(db: D1Database, invoice: Invoice, ledger: Ledger, creditRef?: string | RawSql): Settlement {
  const balance = balanceOf(invoice, ledger);
  const status = deriveInvoiceStatus(invoice.status, balance);
  const cancelledByCredit = status === "Cancelled" && invoice.status !== "Cancelled";
  const statement = invoices.update(db, invoice.id, {
    status,
    paidDate: lastPaymentDate(ledger.payments),
    ...(cancelledByCredit ? { cancelReason: creditRef ?? "Fully credited" } : {}),
    updatedAt: new Date().toISOString(),
  });
  return { status, balance, statement };
}
