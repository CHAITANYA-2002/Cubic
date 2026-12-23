import { useState } from "react";
import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { formatMoney, type BillingCurrency } from "@shared/money";
import type { PortalViewV2 } from "@shared/delivery";
import { PageMeta } from "@/components/PageMeta";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { LogoMark } from "@/components/site/Logo";
import { usePortal } from "@/lib/delivery-api";
import { formatDate, useNoIndex } from "@/lib/os-api";
import { PortalQuoteActions } from "./os/billing/PortalQuoteActions";
import { PortalStatement } from "./os/billing/PortalStatement";
import { PortalRequest } from "./os/care/PortalRequest";
import { PortalChanges } from "./portal/Changes";
import { ClientOwes } from "./portal/ClientOwes";
import { MilestoneApprovals } from "./portal/MilestoneApprovals";
import { SharedFiles } from "./portal/SharedFiles";

type PortalInvoice = PortalViewV2["invoices"][number];

/** Sent invoices summed per currency: amounts are never mixed across currencies. */
function outstandingByCurrency(invoices: PortalInvoice[]): Array<[BillingCurrency, number]> {
  const sent = invoices.filter((row) => row.kind === "invoice" && row.status === "Sent");
  const currencies = Array.from(new Set(sent.map((row) => row.currency)));
  return currencies.map((currency) => [currency, sent.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.totals.total, 0)]);
}

function InvoiceView({ invoice, data, onBack }: { invoice: PortalInvoice; data: PortalViewV2; onBack: () => void }) {
  return (
    <div className="min-h-screen bg-neutral-200 py-10 print:bg-white print:py-0">
      <PageMeta title={invoice.number} description="Invoice" />
      <div className="mx-auto mb-6 flex max-w-[820px] justify-between px-4 print:hidden">
        <button onClick={onBack} className="text-sm text-neutral-700 underline">← Back to portal</button>
        <button onClick={() => window.print()} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm text-white">Print / Save as PDF</button>
      </div>
      <InvoiceDocument invoice={invoice} business={data.business} client={data.client} />
    </div>
  );
}

function Projects({ token, data }: { token: string; data: PortalViewV2 }) {
  return (
    <section className="space-y-6">
      <h2 className="text-sm font-semibold uppercase tracking-[0.2em] t-muted">Projects</h2>
      {data.projects.length === 0 && <p className="t-muted">Your project will appear here once kickoff is scheduled.</p>}
      {data.projects.map((project) => (
        <article key={project.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-xl t-primary">{project.name}</h3>
              <p className="text-xs t-muted">{project.service} · started {formatDate(project.startDate)}{project.dueDate && ` · target ${formatDate(project.dueDate)}`}</p>
            </div>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs t-secondary">{project.status}</span>
          </div>
          <MilestoneApprovals token={token} project={project} />
          {project.updates.length > 0 && (
            <div className="mt-6 border-t border-white/5 pt-5">
              <p className="mb-3 text-xs uppercase tracking-[0.15em] t-muted">Updates</p>
              <ul className="space-y-4">
                {project.updates.map((u) => (
                  <li key={u.id} className="text-sm">
                    <p className="text-xs t-muted">{formatDate(u.date)}</p>
                    <p className="whitespace-pre-line t-secondary">{u.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

function Invoices({ token, data, onOpen, onChanged }: { token: string; data: PortalViewV2; onOpen: (id: number) => void; onChanged: () => void }) {
  if (data.invoices.length === 0) return null;
  return (
    <section className="mt-12 space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-[0.2em] t-muted">Quotes &amp; invoices</h2>
      <ul className="divide-y divide-white/5 rounded-2xl border border-white/10">
        {data.invoices.map((row) => (
          <li key={row.id} className="space-y-2 px-5 py-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                <span className="t-primary">{row.number}</span>
                <span className="ml-3 text-xs t-muted">{row.kind === "quote" ? "Quote" : "Invoice"} · {formatDate(row.issueDate)}</span>
              </span>
              <span className="flex items-center gap-4">
                <span className="t-primary">{formatMoney(row.totals.total, row.currency)}</span>
                <span className="text-xs t-muted">{row.status}</span>
                <button onClick={() => onOpen(row.id)} className="text-xs text-[var(--accent-primary)] hover:underline">View</button>
              </span>
            </div>
            {row.kind === "quote" && <PortalQuoteActions token={token} quote={row} onChanged={onChanged} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Portal() {
  useNoIndex();
  const { token = "" } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = usePortal(token);
  const [openInvoice, setOpenInvoice] = useState<number | null>(null);

  if (isLoading) return <p className="p-10 text-center t-muted">Loading your project…</p>;
  if (error || !data) return <p className="mx-auto max-w-md p-10 text-center t-secondary">{error instanceof Error ? error.message : "Not found"}</p>;

  const selected = data.invoices.find((row) => row.id === openInvoice);
  if (selected) return <InvoiceView invoice={selected} data={data} onBack={() => setOpenInvoice(null)} />;

  const outstanding = outstandingByCurrency(data.invoices);
  const partPaid = data.invoices.filter((row) => row.kind === "invoice" && row.status === "Part-paid").length;
  const projectName = (id: number | null) => data.projects.find((p) => p.id === id)?.name ?? "";
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["portal", token] });

  return (
    <>
      <PageMeta title={`${data.client.company || data.client.name} · Client portal`} description="Project status, milestones and invoices" />
      <main className="mx-auto min-h-screen max-w-4xl px-4 py-12 md:py-16">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-8">
          <div>
            <div className="mb-3 flex items-center gap-3"><LogoMark /><p className="label">{data.business.businessName} · Client portal</p></div>
            <h1 className="text-3xl t-primary md:text-4xl">{data.client.company || data.client.name}</h1>
          </div>
          <div className="text-right text-sm t-muted">
            <p>Questions? {data.business.email}</p>
            <p>{data.business.phone}</p>
          </div>
        </header>

        {(outstanding.length > 0 || partPaid > 0) && (
          <div className="mb-8 rounded-2xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/5 p-5 text-sm t-secondary">
            {outstanding.length > 0 && <>Outstanding balance: <b className="t-primary">{outstanding.map(([currency, total]) => formatMoney(total, currency)).join(" + ")}</b></>}
            {partPaid > 0 && <> {outstanding.length > 0 ? "plus" : "You have"} {partPaid} part-paid invoice{partPaid === 1 ? "" : "s"}</>}
            {data.business.upiId && <> · UPI <b className="t-primary">{data.business.upiId}</b></>}
          </div>
        )}

        <Projects token={token} data={data} />
        <ClientOwes token={token} />
        <PortalChanges token={token} />
        <SharedFiles token={token} projectName={projectName} />
        <Invoices token={token} data={data} onOpen={setOpenInvoice} onChanged={refresh} />
        <div className="mt-12">
          <PortalStatement token={token} />
        </div>
        <PortalRequest token={token} />

        <footer className="mt-16 text-center text-xs t-muted">This page is private to you. Please don't share the link.</footer>
      </main>
    </>
  );
}
