import { useState } from "react";
import { Link } from "wouter";
import { addDays, legalMoves } from "@shared/billing";
import { invoiceLabel, invoiceTotals, todayIso, type Invoice } from "@shared/os";
import { useBillingInfo, useInvoiceLedger } from "@/lib/billing-api";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { recordHref } from "@/lib/record-link";
import { Actions, Badge, dangerButton, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { InvoiceCreditNotes } from "./CreditNotes";
import { displayStatus, gstLabels, money, statusTone } from "./labels";
import { PaymentsPanel } from "./PaymentsPanel";

/** An issued invoice or quote: legal status moves, notes, payments and credit notes. */
export function InvoiceDetail({ invoice, clientName, onClose, onConverted }: { invoice: Invoice; clientName: string; onClose: () => void; onConverted: (draft: Invoice) => void }) {
  const ledger = useInvoiceLedger(invoice.kind === "invoice" ? invoice.id : null);
  const totals = invoiceTotals(invoice);
  const status = displayStatus(invoice, todayIso());
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 text-sm">
          <p className="t-secondary">{clientName} · issued {formatDate(invoice.issueDate)}{invoice.dueDate && ` · ${invoice.kind === "quote" ? "valid until" : "due"} ${formatDate(invoice.dueDate)}`}</p>
          <p className="text-xs t-muted">{gstLabels[invoice.gstMode]}{invoice.placeOfSupply && ` · place of supply ${invoice.placeOfSupply}`}{invoice.currency !== "INR" && ` · ${invoice.currency} at ₹${invoice.fxToInr}`}{invoice.lutArn && ` · LUT ${invoice.lutArn}`}</p>
          {invoice.decidedBy && <p className="text-xs t-muted">{invoice.status} by {invoice.decidedBy} on {formatDate(invoice.decidedAt)}</p>}
          {invoice.cancelReason && <p className="text-xs text-red-300">Cancelled: {invoice.cancelReason}</p>}
        </div>
        <div className="text-right">
          <Badge tone={statusTone[status]}>{status}</Badge>
          <p className="mt-2 text-xl font-semibold t-primary">{money(totals.total, invoice.currency)}</p>
          {ledger.data && ledger.data.balance.balance > 0 && <p className="text-xs text-amber-300">Balance due {money(ledger.data.balance.balance, invoice.currency)}</p>}
        </div>
      </div>
      <StatusActions invoice={invoice} hasPayments={(ledger.data?.payments.length ?? 0) > 0} onConverted={onConverted} />
      <NotesEditor invoice={invoice} />
      {invoice.kind === "invoice" && ledger.data && <PaymentsPanel invoice={invoice} ledger={ledger.data} />}
      {invoice.kind === "invoice" && ledger.data && <InvoiceCreditNotes invoice={invoice} ledger={ledger.data} />}
      <FormError error={ledger.error} />
      <Actions>
        <Link href={`/admin/print/${invoice.id}`} className={ghostButton}>PDF</Link>
        <button type="button" onClick={onClose} className={primaryButton}>Done</button>
      </Actions>
    </div>
  );
}

function StatusActions({ invoice, hasPayments, onConverted }: { invoice: Invoice; hasPayments: boolean; onConverted: (draft: Invoice) => void }) {
  const { data: info } = useBillingInfo();
  const [note, setNote] = useState("");
  const moves = legalMoves(invoice.kind, invoice.status, { hasPayments });
  const patch = useOsMutation((body: Record<string, unknown>) => osFetch<Invoice>("PATCH", `/api/os/invoices/${invoice.id}`, body));
  const decide = useOsMutation((decision: "Accepted" | "Declined") => osFetch("POST", `/api/os/invoices/${invoice.id}/decision`, { decision, note }));
  const convert = useOsMutation(() =>
    osFetch<Invoice>("POST", "/api/os/invoices", { ...invoice, kind: "invoice", status: "Draft", issueDate: todayIso(), dueDate: addDays(todayIso(), info?.paymentTermsDays ?? 15), paidDate: "", milestoneId: "", cancelReason: "", fxToInr: 1 }),
  );
  const cancel = () => {
    const reason = prompt(invoice.kind === "quote" ? "Why is this quote withdrawn?" : "Why is this invoice cancelled? (It stays in the GST series.)");
    if (reason && reason.trim().length >= 3) patch.mutate({ status: "Cancelled", cancelReason: reason.trim() });
  };
  const quoteOpen = invoice.kind === "quote" && (invoice.status === "Sent" || invoice.status === "Accepted");
  if (moves.length === 0 && !quoteOpen) return null;
  return (
    <div className="space-y-2 rounded-xl border border-white/10 p-3">
      {invoice.kind === "quote" && moves.includes("Accepted") && (
        <Field label="Decision note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="Accepted on the call, by email…" /></Field>
      )}
      <div className="flex flex-wrap gap-2">
        {moves.includes("Accepted") && <button type="button" onClick={() => decide.mutate("Accepted")} className={primaryButton}>Mark accepted</button>}
        {moves.includes("Declined") && <button type="button" onClick={() => decide.mutate("Declined")} className={ghostButton}>Mark declined</button>}
        {moves.includes("Paid") && <button type="button" onClick={() => confirm("Record a payment for the full balance due, dated today?") && patch.mutate({ status: "Paid" })} className={ghostButton}>Mark paid (balance)</button>}
        {quoteOpen && <button type="button" onClick={() => convert.mutate(undefined, { onSuccess: onConverted })} className={ghostButton}>Convert to invoice</button>}
        {invoice.kind === "quote" && invoice.status === "Accepted" && invoice.dealId && (
          <Link href={recordHref("pipeline", invoice.dealId)} className={primaryButton}>Start project (Mark won) →</Link>
        )}
        {moves.includes("Cancelled") && <button type="button" onClick={cancel} className={dangerButton}>Cancel…</button>}
      </div>
      {invoice.kind === "invoice" && invoice.status !== "Cancelled" && hasPayments && <p className="text-xs t-muted">This invoice has payments, so it cannot be cancelled. Issue a credit note instead.</p>}
      <FormError error={patch.error || decide.error || convert.error} />
    </div>
  );
}

function NotesEditor({ invoice }: { invoice: Invoice }) {
  const [notes, setNotes] = useState(invoice.notes);
  const save = useOsMutation(() => osFetch("PATCH", `/api/os/invoices/${invoice.id}`, { notes }));
  return (
    <div className="space-y-2">
      <Field label="Notes" hint={`Issued: ${invoiceLabel(invoice)} is locked. Only notes and legal status moves change.`}>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
      </Field>
      {notes !== invoice.notes && <button type="button" disabled={save.isPending} onClick={() => save.mutate(undefined)} className={ghostButton}>Save notes</button>}
      <FormError error={save.error} />
    </div>
  );
}
