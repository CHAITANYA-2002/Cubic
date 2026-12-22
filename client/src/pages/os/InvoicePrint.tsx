import type { ReactNode } from "react";
import { Link, useParams, useSearch } from "wouter";
import { invoiceLabel, todayIso } from "@shared/os";
import { CreditNoteDocument, DocumentHeader, InvoiceDocument, Paper } from "@/components/InvoiceDocument";
import { PageMeta } from "@/components/PageMeta";
import { useBillingInfo, useCreditNotes, useStatement } from "@/lib/billing-api";
import { useAdminSession, useNoIndex, useOsState, type OsState } from "@/lib/os-api";
import { StatementTable } from "./billing/StatementTable";

type Doc = "invoice" | "cn" | "statement";

/** /admin/print/:id — an invoice or quote; ?doc=cn prints a credit note, ?doc=statement a client statement. */
export default function InvoicePrint() {
  const { id } = useParams<{ id: string }>();
  const doc = (new URLSearchParams(useSearch()).get("doc") ?? "invoice") as Doc;
  useNoIndex();
  const signedIn = useAdminSession();
  const { data, isLoading, error } = useOsState();

  if (signedIn === false) return <p className="p-10 t-muted">Sign in at <Link href="/admin" className="underline">/admin</Link> first.</p>;
  if (isLoading) return <p className="p-10 t-muted">Loading…</p>;
  if (error || !data) return <p className="p-10 text-red-400">{error instanceof Error ? error.message : "Could not load"}</p>;
  if (doc === "cn") return <CreditNotePrint id={Number(id)} state={data} />;
  if (doc === "statement") return <StatementPrint clientId={Number(id)} state={data} />;
  return <InvoiceOnly id={Number(id)} state={data} />;
}

function Shell({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-200 py-10 print:bg-white print:py-0">
      <PageMeta title={title} description="Invoice" />
      <div className="mx-auto mb-6 flex max-w-[820px] justify-between px-4 print:hidden">
        <Link href={back} className="text-sm text-neutral-700 underline">← Back</Link>
        <button onClick={() => window.print()} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm text-white">Print / Save as PDF</button>
      </div>
      {children}
    </div>
  );
}

function InvoiceOnly({ id, state }: { id: number; state: OsState }) {
  const { data: info } = useBillingInfo();
  const invoice = state.invoices.find((row) => row.id === id);
  const client = invoice && state.clients.find((row) => row.id === invoice.clientId);
  if (!invoice || !client) return <p className="p-10 t-muted">Document not found.</p>;
  return (
    <Shell title={invoiceLabel(invoice)} back={`/admin/invoices/${invoice.id}`}>
      <InvoiceDocument invoice={invoice} business={state.settings} client={client} billing={{ foreign: info?.billing.foreign, iec: info?.billing.iec }} />
    </Shell>
  );
}

function CreditNotePrint({ id, state }: { id: number; state: OsState }) {
  // No FY filter: every credit note.
  const { data: notes, isLoading } = useCreditNotes("");
  const note = notes?.find((row) => row.id === id);
  if (!note) return <p className="p-10 t-muted">{isLoading ? "Loading…" : "Credit note not found."}</p>;
  const invoice = state.invoices.find((row) => row.id === note.invoiceId);
  const client = state.clients.find((row) => row.id === note.clientId);
  if (!client) return <p className="p-10 t-muted">Client not found.</p>;
  return (
    <Shell title={note.number} back="/admin/invoices">
      <CreditNoteDocument note={note} invoiceNumber={note.invoiceNumber} invoiceDate={invoice?.issueDate ?? ""} business={state.settings} client={client} />
    </Shell>
  );
}

function StatementPrint({ clientId, state }: { clientId: number; state: OsState }) {
  const { data, isLoading } = useStatement(clientId);
  const client = state.clients.find((row) => row.id === clientId);
  if (isLoading) return <p className="p-10 t-muted">Loading…</p>;
  if (!data || !client) return <p className="p-10 t-muted">Statement not found.</p>;
  return (
    <Shell title={`Statement · ${client.company || client.name}`} back={`/admin/clients/${clientId}`}>
      <Paper>
        <DocumentHeader business={state.settings} title="Statement of account" number={client.company || client.name}>
          <p className="text-neutral-600">As of {todayIso()}</p>
        </DocumentHeader>
        <div className="space-y-6 py-6">
          {data.sections.length === 0 ? <p className="text-neutral-500">No issued invoices.</p> : data.sections.map((section) => <StatementTable key={section.currency} section={section} light />)}
        </div>
      </Paper>
    </Shell>
  );
}
