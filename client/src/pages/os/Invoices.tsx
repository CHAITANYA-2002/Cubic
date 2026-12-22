import { useState } from "react";
import { Link } from "wouter";
import { invoiceLabel, invoiceTotals, todayIso, type Invoice } from "@shared/os";
import { useBillingInfo } from "@/lib/billing-api";
import { useRecurringRules } from "@/lib/extras-api";
import { formatDate, osFetch, useOsMutation, useOsState, type OsState } from "@/lib/os-api";
import { useCloseRecord, useRecordId } from "@/lib/record-link";
import { CreditNotesView } from "./billing/CreditNotes";
import { GstReturn } from "./billing/GstReturn";
import { InvoiceDetail } from "./billing/InvoiceDetail";
import { InvoiceForm } from "./billing/InvoiceForm";
import { displayStatus, money, statusTone } from "./billing/labels";
import { TdsRegister } from "./billing/TdsRegister";
import { Badge, Empty, FormError, Modal, Panel, primaryButton } from "./ui";

type View = "invoice" | "quote" | "payments" | "credit-notes" | "gst";

const VIEWS: Array<{ id: View; label: string; gstOnly?: boolean }> = [
  { id: "invoice", label: "Invoices" },
  { id: "quote", label: "Quotes" },
  { id: "payments", label: "Payments & TDS" },
  { id: "credit-notes", label: "Credit notes" },
  { id: "gst", label: "GST return", gstOnly: true },
];

export default function InvoicesView() {
  const { data, isLoading } = useOsState();
  const { data: info } = useBillingInfo();
  const recordId = useRecordId();
  const closeRecord = useCloseRecord("invoices");
  const [view, setView] = useState<View>("invoice");
  const [editing, setEditing] = useState<Invoice | "new" | null>(null);

  if (isLoading || !data) return <p className="t-muted">Loading…</p>;
  const linked = recordId ? data.invoices.find((row) => row.id === recordId) ?? null : null;
  const open = editing ?? linked;
  const kind: Invoice["kind"] = view === "quote" ? "quote" : "invoice";
  const close = () => {
    setEditing(null);
    if (recordId) closeRecord();
  };
  const clientName = (id: number) => {
    const client = data.clients.find((c) => c.id === id);
    return client ? client.company || client.name : "Unknown";
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Finance</p>
          <h1 className="text-3xl t-primary">Invoices &amp; quotes</h1>
        </div>
        {(view === "invoice" || view === "quote") && <button onClick={() => setEditing("new")} className={primaryButton}>New {kind}</button>}
      </header>

      <div className="flex flex-wrap gap-2">
        {VIEWS.filter((v) => !v.gstOnly || Boolean(info?.gstin)).map((v) => (
          <button key={v.id} onClick={() => setView(v.id)} className={`rounded-xl px-4 py-2 text-sm ${view === v.id ? "bg-white/10 t-primary" : "t-muted hover:bg-white/5"}`}>{v.label}</button>
        ))}
      </div>

      {(view === "invoice" || view === "quote") && <DocumentTable state={data} kind={kind} clientName={clientName} onOpen={setEditing} />}
      {view === "payments" && <TdsRegister />}
      {view === "credit-notes" && <CreditNotesView />}
      {view === "gst" && <GstReturn />}

      <Modal open={open !== null} onClose={close} title={open === "new" ? `New ${kind}` : open ? invoiceLabel(open) : ""} wide>
        {open === "new" && <InvoiceForm invoice={null} kind={kind} onClose={close} />}
        {open && open !== "new" && open.status === "Draft" && <InvoiceForm invoice={open} kind={open.kind} onClose={close} />}
        {open && open !== "new" && open.status !== "Draft" && (
          <InvoiceDetail
            key={open.id}
            invoice={data.invoices.find((row) => row.id === open.id) ?? open}
            clientName={clientName(open.clientId)}
            onClose={close}
            onConverted={(draft) => {
              setView("invoice");
              setEditing(draft);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function DocumentTable({ state, kind, clientName, onOpen }: { state: OsState; kind: Invoice["kind"]; clientName: (id: number) => string; onOpen: (row: Invoice) => void }) {
  const rules = useRecurringRules();
  const setRepeat = useOsMutation(({ id, active }: { id: number; active: boolean }) => osFetch("PUT", `/api/os/invoices/${id}/recurring`, { active, dayOfMonth: 1 }));
  const issue = useOsMutation((id: number) => osFetch("PATCH", `/api/os/invoices/${id}`, { status: "Sent" }));
  const repeats = (id: number) => Boolean(rules.data?.find((rule) => rule.invoiceId === id && rule.active));
  const today = todayIso();
  const rows = state.invoices.filter((row) => row.kind === kind);

  if (rows.length === 0) return <Panel><Empty>No {kind === "invoice" ? "invoices" : "quotes"} yet.</Empty></Panel>;
  return (
    <Panel className="overflow-x-auto">
      <FormError error={issue.error || setRepeat.error} />
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="t-muted">
          <tr>{["Number", "Client", "Issued", kind === "quote" ? "Valid until" : "Due", "Total", "Status", ""].map((h) => <th key={h} className="pb-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {rows.map((row) => {
            const status = displayStatus(row, today);
            return (
              <tr key={row.id}>
                <td className="py-3"><button onClick={() => onOpen(row)} className="t-primary hover:underline">{invoiceLabel(row)}</button></td>
                <td className="py-3 t-secondary">{clientName(row.clientId)}</td>
                <td className="py-3 t-muted">{formatDate(row.issueDate)}</td>
                <td className="py-3 t-muted">{formatDate(row.dueDate)}</td>
                <td className="py-3 t-primary">{money(invoiceTotals(row).total, row.currency)}</td>
                <td className="py-3"><Badge tone={statusTone[status]}>{status}</Badge></td>
                <td className="py-3 text-right">
                  <span className="flex justify-end gap-3 text-xs">
                    <Link href={`/admin/print/${row.id}`} className="t-muted hover:t-primary">PDF</Link>
                    {row.status === "Draft" && <button onClick={() => issue.mutate(row.id)} className="t-muted hover:t-primary">{kind === "invoice" ? "Issue" : "Mark sent"}</button>}
                    {(row.status === "Sent" || row.status === "Part-paid") && kind === "invoice" && <button onClick={() => onOpen(row)} className="text-emerald-300">Record payment</button>}
                    {row.kind === "invoice" && (row.status !== "Cancelled" || repeats(row.id)) && (
                      <button
                        onClick={() => setRepeat.mutate({ id: row.id, active: !repeats(row.id) })}
                        className={repeats(row.id) ? "text-sky-300" : "t-muted hover:t-primary"}
                        title="Create a draft copy of this invoice on the 1st of every month (care plans, retainers)"
                      >
                        {repeats(row.id) ? "Repeats monthly ✓" : "Repeat monthly"}
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
