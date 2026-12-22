import { useState, type FormEvent } from "react";
import { PAYMENT_METHODS, type Payment, type PaymentInput } from "@shared/billing";
import { todayIso, type Invoice } from "@shared/os";
import type { InvoiceLedger } from "@/lib/billing-api";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { Actions, Badge, Empty, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { money } from "./labels";

const blankPayment = (balance: number, foreign: boolean): PaymentInput => ({
  date: todayIso(),
  amount: balance,
  tds: 0,
  method: foreign ? "Wire" : "NEFT/IMPS",
  reference: "",
  inrReceived: 0,
  bankChargesInr: 0,
  firaRef: "",
  tdsCertificate: false,
  notes: "",
});

/** Payments on one invoice: the list, TDS certificate ticks, and "Record payment". */
export function PaymentsPanel({ invoice, ledger }: { invoice: Invoice; ledger: InvoiceLedger }) {
  const [adding, setAdding] = useState(false);
  const open = invoice.kind === "invoice" && (invoice.status === "Sent" || invoice.status === "Part-paid");
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold t-primary">Payments</h3>
        {open && !adding && <button type="button" onClick={() => setAdding(true)} className={ghostButton}>Record payment</button>}
      </div>
      {adding && <PaymentForm invoice={invoice} balance={ledger.balance.balance} onDone={() => setAdding(false)} />}
      {ledger.payments.length === 0 ? <Empty>No payments yet.</Empty> : <PaymentList invoice={invoice} rows={ledger.payments} />}
    </section>
  );
}

function PaymentList({ invoice, rows }: { invoice: Invoice; rows: Payment[] }) {
  const me = useMe();
  const patch = useOsMutation(({ id, tdsCertificate }: { id: number; tdsCertificate: boolean }) => osFetch("PATCH", `/api/os/payments/${id}`, { tdsCertificate }));
  const remove = useOsMutation((id: number) => osFetch("DELETE", `/api/os/payments/${id}`));
  return (
    <>
      <FormError error={patch.error || remove.error} />
      <ul className="divide-y divide-white/5 text-sm">
        {rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="w-24 t-muted">{formatDate(p.date)}</span>
            <span className="flex-1 t-primary">
              {money(p.amount, invoice.currency)}
              {p.tds > 0 && <span className="t-muted"> + TDS {money(p.tds, invoice.currency)}</span>}
              <span className="block text-xs t-muted">{[p.method, p.reference, p.firaRef && `FIRA ${p.firaRef}`, p.inrReceived && invoice.currency !== "INR" ? `₹ received ${money(p.inrReceived)}` : ""].filter(Boolean).join(" · ")}</span>
            </span>
            {p.tds > 0 && (
              <label className="flex items-center gap-1 text-xs t-muted">
                <input type="checkbox" checked={p.tdsCertificate} onChange={(e) => patch.mutate({ id: p.id, tdsCertificate: e.target.checked })} /> Form 16A received
              </label>
            )}
            {isAdminRole(me.role) && (
              <button type="button" onClick={() => confirm("Delete this payment? The invoice status is recalculated.") && remove.mutate(p.id)} className="text-xs text-red-300">Delete</button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function PaymentForm({ invoice, balance, onDone }: { invoice: Invoice; balance: number; onDone: () => void }) {
  const foreign = invoice.currency !== "INR";
  const [draft, setDraft] = useState<PaymentInput>(blankPayment(balance, foreign));
  const set = <K extends keyof PaymentInput>(key: K, value: PaymentInput[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => osFetch("POST", `/api/os/invoices/${invoice.id}/payments`, draft));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    save.mutate(undefined, { onSuccess: onDone });
  };
  const left = Math.max(0, balance - draft.amount - draft.tds);
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-4">
      <p className="text-xs t-muted">Balance due {money(balance, invoice.currency)}. {left > 0 ? <Badge tone="warn">Leaves {money(left, invoice.currency)}: Part-paid</Badge> : <Badge tone="good">Settles the invoice</Badge>}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date"><input type="date" required value={draft.date} onChange={(e) => set("date", e.target.value)} className={inputClass} /></Field>
        <Field label={`Amount received (${invoice.currency})`}><input type="number" min={0} step="any" value={draft.amount} onChange={(e) => set("amount", Number(e.target.value))} className={inputClass} /></Field>
        <Field label={`TDS withheld (${invoice.currency})`} hint="Deducted at source by the client"><input type="number" min={0} step="any" value={draft.tds} onChange={(e) => set("tds", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Method">
          <select value={draft.method} onChange={(e) => set("method", e.target.value as PaymentInput["method"])} className={inputClass}>
            <option value="">—</option>
            {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Reference" hint="UTR, cheque or transfer id"><input value={draft.reference} onChange={(e) => set("reference", e.target.value)} className={inputClass} /></Field>
        {foreign && <Field label="₹ actually credited"><input type="number" min={0} step="any" value={draft.inrReceived || ""} onChange={(e) => set("inrReceived", Number(e.target.value))} className={inputClass} /></Field>}
        {foreign && <Field label="Bank charges (₹)"><input type="number" min={0} step="any" value={draft.bankChargesInr || ""} onChange={(e) => set("bankChargesInr", Number(e.target.value))} className={inputClass} /></Field>}
        {foreign && <Field label="FIRA / FIRC reference"><input value={draft.firaRef} onChange={(e) => set("firaRef", e.target.value)} className={inputClass} /></Field>}
      </div>
      <Field label="Notes"><input value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error} />
      <Actions>
        <button type="button" onClick={onDone} className={ghostButton}>Cancel</button>
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save payment"}</button>
      </Actions>
    </form>
  );
}
