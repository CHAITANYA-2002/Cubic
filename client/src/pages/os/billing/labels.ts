import { GST_STATES, quoteStatus } from "@shared/billing";
import { formatMoney, type BillingCurrency } from "@shared/money";
import { isInvoiceOverdue, type GST_MODES, type Invoice } from "@shared/os";

type Tone = "default" | "good" | "warn" | "bad" | "info";

export const statusTone: Record<Invoice["status"] | "Expired" | "Overdue", Tone> = {
  Draft: "default",
  Sent: "info",
  "Part-paid": "warn",
  Paid: "good",
  Cancelled: "bad",
  Accepted: "good",
  Declined: "bad",
  Expired: "warn",
  Overdue: "bad",
};

export const gstLabels: Record<(typeof GST_MODES)[number], string> = {
  none: "No GST",
  igst: "IGST (other state)",
  cgst_sgst: "CGST + SGST (same state)",
  export_lut: "Export (LUT, no IGST)",
};

/** What the list shows: Overdue for an unpaid past-due invoice, Expired for a lapsed quote. */
export function displayStatus(doc: Pick<Invoice, "kind" | "status" | "dueDate">, today: string): Invoice["status"] | "Expired" | "Overdue" {
  if (isInvoiceOverdue(doc, today)) return "Overdue";
  return quoteStatus(doc, today);
}

export const money = (amount: number, currency: BillingCurrency = "INR") => formatMoney(amount, currency);

export const stateOptions = Object.entries(GST_STATES).map(([code, name]) => ({ code, label: `${code} · ${name}` }));

/** Current FY as "26-27", and the last few for pickers. */
export function recentFys(today: string, count = 4): string[] {
  const [year, month] = today.split("-").map(Number);
  const start = month >= 4 ? year : year - 1;
  return Array.from({ length: count }, (_, i) => {
    const y = start - i;
    return `${String(y % 100).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}`;
  });
}
