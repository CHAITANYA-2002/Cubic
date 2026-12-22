import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { creditableRemaining } from "@shared/billing";
import { invoiceTotals, todayIso, type Invoice, type LineItem } from "@shared/os";
import { useBillingInfo, useCreditNotes, type InvoiceLedger } from "@/lib/billing-api";
import { formatDate, osFetch, saveBlob, toCsv, useOsMutation } from "@/lib/os-api";
import { Actions, Empty, Field, FormError, ghostButton, inputClass, Panel, primaryButton } from "../ui";
import { money, recentFys } from "./labels";

/** Credit notes on one invoice, plus "Issue credit note". */
export function InvoiceCreditNotes({ invoice, ledger }: { invoice: Invoice; ledger: InvoiceLedger }) {
  const [adding, setAdding] = useState(false);
  const remaining = creditableRemaining(invoice, ledger.creditNotes);
  const canCredit = invoice.kind === "invoice" && Boolean(invoice.number) && invoice.status !== "Cancelled" && remaining > 0;
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold t-primary">Credit notes</h3>
        {canCredit && !adding && <button type="button" onClick={() => setAdding(true)} className={ghostButton}>Issue credit note</button>}
      </div>
      {adding && <CreditNoteForm invoice={invoice} remaining={remaining} allowFull={ledger.creditNotes.length === 0} onDone={() => setAdding(false)} />}
      {ledger.creditNotes.length === 0 ? (
        <p className="text-xs t-muted">None. To correct an issued invoice with payments, issue a credit note rather than cancelling it.</p>
      ) : (
        <ul className="divide-y divide-white/5 text-sm">
          {ledger.creditNotes.map((cn) => (
            <li key={cn.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="w-24 t-muted">{formatDate(cn.issueDate)}</span>
              <span className="flex-1 t-primary">{cn.number}<span className="block text-xs t-muted">{cn.reason}</span></span>
              <span className="t-primary">{money(invoiceTotals(cn).total, cn.currency)}</span>
              <Link href={`/admin/print/${cn.id}?doc=cn`} className="text-xs t-muted hover:t-primary">PDF</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CreditNoteForm({ invoice, remaining, allowFull, onDone }: { invoice: Invoice; remaining: number; allowFull: boolean; onDone: () => void }) {
  const { data: info } = useBillingInfo();
  const [issueDate, setIssueDate] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [full, setFull] = useState(false);
  const [items, setItems] = useState<LineItem[]>([{ description: `Credit against ${invoice.number}`, qty: 1, rateInr: 0, sac: invoice.items[0]?.sac ?? info?.billing.defaultSac ?? "" }]);
  const save = useOsMutation(() => osFetch("POST", `/api/os/invoices/${invoice.id}/credit-notes`, { issueDate, reason, full, items: full ? [] : items }));
  const total = full ? invoiceTotals(invoice).total : invoiceTotals({ items, gstMode: invoice.gstMode, gstRate: invoice.gstRate }).total;
  const setItem = (index: number, change: Partial<LineItem>) => setItems(items.map((item, i) => (i === index ? { ...item, ...change } : item)));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    save.mutate(undefined, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-4">
      <p className="text-xs t-muted">Up to {money(remaining, invoice.currency)} can be credited. Tax head and rate follow the invoice.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Credit note date"><input type="date" required value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={inputClass} /></Field>
        <Field label="Reason"><input required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} placeholder="Scope reduced, discount agreed…" /></Field>
      </div>
      {allowFull && (
        <label className="flex items-center gap-2 text-sm t-secondary">
          <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} /> Credit the full invoice
        </label>
      )}
      {!full &&
        items.map((item, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_90px_70px_120px]">
            <input required value={item.description} onChange={(e) => setItem(index, { description: e.target.value })} className={inputClass} aria-label="Description" />
            <input value={item.sac ?? ""} onChange={(e) => setItem(index, { sac: e.target.value.replace(/\D/g, "").slice(0, 8) })} className={inputClass} placeholder="SAC" aria-label="SAC code" />
            <input type="number" min={0.01} step="any" value={item.qty} onChange={(e) => setItem(index, { qty: Number(e.target.value) })} className={inputClass} aria-label="Quantity" />
            <input type="number" min={0} value={item.rateInr} onChange={(e) => setItem(index, { rateInr: Number(e.target.value) })} className={inputClass} aria-label={`Rate in ${invoice.currency}`} />
          </div>
        ))}
      <p className="text-right text-sm t-primary">Credit note total {money(total, invoice.currency)}</p>
      <FormError error={save.error} />
      <Actions>
        <button type="button" onClick={onDone} className={ghostButton}>Cancel</button>
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Issuing…" : "Issue credit note"}</button>
      </Actions>
    </form>
  );
}

/** The Credit notes tab: every note in a financial year, with CSV export. */
export function CreditNotesView() {
  const fys = recentFys(todayIso());
  const [fy, setFy] = useState(fys[0]);
  const { data: rows = [], isLoading, error } = useCreditNotes(fy);
  const exportCsv = () => {
    const body = rows.map((r) => [r.number, r.issueDate, r.invoiceNumber, r.clientName, r.currency, invoiceTotals(r).subtotal, invoiceTotals(r).tax, invoiceTotals(r).total, r.reason]);
    saveBlob(new Blob([toCsv([["Number", "Date", "Invoice", "Client", "Currency", "Taxable", "Tax", "Total", "Reason"], ...body])], { type: "text/csv" }), `cubic-credit-notes-${fy}.csv`);
  };
  return (
    <Panel
      title="Credit notes"
      action={
        <span className="flex gap-2">
          <select aria-label="Financial year" value={fy} onChange={(e) => setFy(e.target.value)} className={`${inputClass} !w-auto`}>{fys.map((f) => <option key={f} value={f}>FY {f}</option>)}</select>
          <button type="button" onClick={exportCsv} disabled={rows.length === 0} className={ghostButton}>CSV</button>
        </span>
      }
    >
      <FormError error={error} />
      {isLoading ? <p className="t-muted">Loading…</p> : rows.length === 0 ? <Empty>No credit notes in FY {fy}. Issue one from an invoice.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="t-muted"><tr>{["Number", "Date", "Invoice", "Client", "Total", "Reason", ""].map((h) => <th key={h} className="pb-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 t-primary">{r.number}</td>
                  <td className="py-2 t-muted">{formatDate(r.issueDate)}</td>
                  <td className="py-2"><Link href={`/admin/invoices/${r.invoiceId}`} className="t-secondary hover:underline">{r.invoiceNumber}</Link></td>
                  <td className="py-2 t-secondary">{r.clientName}</td>
                  <td className="py-2 t-primary">{money(invoiceTotals(r).total, r.currency)}</td>
                  <td className="py-2 t-muted">{r.reason}</td>
                  <td className="py-2 text-right"><Link href={`/admin/print/${r.id}?doc=cn`} className="text-xs t-muted hover:t-primary">PDF</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
