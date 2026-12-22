import { financialYear } from "../../shared/billing";
import { todayIso, type Invoice } from "../../shared/os";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { raw, type RawSql } from "../db/sql";

export { financialYear };

/**
 * GST needs a consecutive series per financial year, so invoices are numbered only when they leave
 * Draft, and numbered invoices can never be deleted. Quotes are numbered on creation.
 */
export const needsNumber = (invoice: Pick<Invoice, "number" | "kind" | "status">) =>
  !invoice.number && !(invoice.kind === "invoice" && invoice.status === "Draft");

type Numbering = { bump: D1PreparedStatement; number: RawSql };

/** Counter bump plus the number that reads it; both must run in the same D1 batch (one transaction). */
function series(db: D1Database, key: string, prefix: string, fy: string): Numbering {
  return {
    bump: db.prepare("INSERT INTO counters (key, value) VALUES (?, 1) ON CONFLICT(key) DO UPDATE SET value = value + 1").bind(key),
    number: raw("? || '/' || ? || '/' || printf('%03d', (SELECT value FROM counters WHERE key = ?))", [prefix, fy, key]),
  };
}

/**
 * The next invoice or quote number. A failed insert rolls the counter back with it, so the series
 * never has gaps.
 */
export function nextNumber(db: D1Database, invoicePrefix: string, kind: Invoice["kind"], issueDate: string): Numbering {
  const fy = financialYear(issueDate || todayIso());
  return series(db, `${kind}-${fy}`, kind === "quote" ? `${invoicePrefix}-Q` : invoicePrefix, fy);
}

/** Credit notes: their own series, {prefix}-CN/26-27/001 (same format as creditNoteNumberFormat). */
export function nextCreditNoteNumber(db: D1Database, invoicePrefix: string, issueDate: string): Numbering {
  const fy = financialYear(issueDate || todayIso());
  return series(db, `credit_note-${fy}`, `${invoicePrefix}-CN`, fy);
}
