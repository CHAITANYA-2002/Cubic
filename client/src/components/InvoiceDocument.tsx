import type { ReactNode } from "react";
import { GST_STATES, type CreditNote, type ForeignAccount } from "@shared/billing";
import { formatMoney, type BillingCurrency } from "@shared/money";
import { invoiceLabel, invoiceTotals, type Invoice, type LineItem, type Settings } from "@shared/os";
import { LogoMark } from "@/components/site/Logo";

export type InvoiceParty = { name: string; company: string; email?: string; gstin?: string; address?: string; country?: string };
export type InvoiceBusiness = Partial<Settings> & Pick<Settings, "businessName">;
/** Optional billing extras: the foreign receiving account and IEC. Absent in views that do not load them. */
export type InvoiceBilling = { foreign?: ForeignAccount | null; iec?: string };

const date = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "—");
const placeLabel = (code: string) => (code ? `${code} · ${GST_STATES[code] ?? "Unknown"}` : "");

/** Paper-style invoice / quote. Always light, so it prints and saves to PDF cleanly. */
export function InvoiceDocument({ invoice, business, client, billing }: { invoice: Invoice; business: InvoiceBusiness; client: InvoiceParty; billing?: InvoiceBilling }) {
  const isQuote = invoice.kind === "quote";
  // A tax invoice is only valid from a GST-registered business.
  const taxInvoice = !isQuote && invoice.gstMode !== "none" && Boolean(business.gstin);
  const title = isQuote ? "Quotation" : taxInvoice ? "Tax Invoice" : "Invoice";
  const currency = invoice.currency ?? "INR";
  const foreign = currency !== "INR" || invoice.gstMode === "export_lut";

  return (
    <Paper>
      <DocumentHeader business={business} title={title} number={invoiceLabel(invoice)} iec={foreign ? billing?.iec : ""}>
        <p className="text-neutral-600">Issued {date(invoice.issueDate)}</p>
        {invoice.dueDate && <p className="text-neutral-600">{isQuote ? "Valid until" : "Due"} {date(invoice.dueDate)}</p>}
        {invoice.status === "Paid" && <Stamp tone="good">PAID {invoice.paidDate && date(invoice.paidDate)}</Stamp>}
        {invoice.status === "Cancelled" && <Stamp tone="bad">CANCELLED</Stamp>}
      </DocumentHeader>
      <PartyBlock label={isQuote ? "Prepared for" : "Billed to"} client={client} placeOfSupply={invoice.placeOfSupply} />
      <LinesTable items={invoice.items} currency={currency} />
      <TotalsBlock doc={invoice} currency={currency} />
      {!isQuote && invoice.gstMode === "export_lut" && (
        <p className="mt-6 rounded border border-neutral-300 p-3 text-xs text-neutral-700">
          Supply meant for export of services under bond or letter of undertaking without payment of integrated tax{invoice.lutArn ? ` (LUT ARN ${invoice.lutArn})` : ""}.
        </p>
      )}
      {invoice.notes && (
        <section className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Notes</p>
          <p className="mt-1 whitespace-pre-line text-neutral-700">{invoice.notes}</p>
        </section>
      )}
      {!isQuote && <PaymentBlock business={business} reference={invoiceLabel(invoice)} foreign={foreign ? billing?.foreign : null} />}
      {taxInvoice && <Signatory business={business} />}
      {business.invoiceFooter && <p className="mt-10 border-t border-neutral-200 pt-4 text-center text-xs text-neutral-500">{business.invoiceFooter}</p>}
    </Paper>
  );
}

/** A credit note against an issued invoice, printed at /admin/print/:id?doc=cn. */
export function CreditNoteDocument({ note, invoiceNumber, invoiceDate, business, client }: { note: CreditNote; invoiceNumber: string; invoiceDate: string; business: InvoiceBusiness; client: InvoiceParty }) {
  return (
    <Paper>
      <DocumentHeader business={business} title="Credit Note" number={note.number}>
        <p className="text-neutral-600">Issued {date(note.issueDate)}</p>
        <p className="text-neutral-600">Against invoice {invoiceNumber} of {date(invoiceDate)}</p>
      </DocumentHeader>
      <PartyBlock label="Issued to" client={client} placeOfSupply={note.placeOfSupply} />
      <LinesTable items={note.items} currency={note.currency} />
      <TotalsBlock doc={note} currency={note.currency} />
      <section className="mt-8">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Reason</p>
        <p className="mt-1 whitespace-pre-line text-neutral-700">{note.reason}</p>
      </section>
      {business.gstin && <Signatory business={business} />}
    </Paper>
  );
}

export function Paper({ children }: { children: ReactNode }) {
  return <article className="invoice-paper mx-auto w-full max-w-[820px] bg-white p-8 text-[13px] leading-relaxed text-neutral-800 shadow-2xl sm:p-12">{children}</article>;
}

export function DocumentHeader({ business, title, number, iec, children }: { business: InvoiceBusiness; title: string; number: string; iec?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-6 border-b border-neutral-200 pb-6">
      <div>
        <p className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-neutral-900">
          <LogoMark className="h-7 w-7 [--logo-copper:#b0763f]" />
          {business.businessName}
        </p>
        {business.legalName && business.legalName !== business.businessName && <p>{business.legalName}</p>}
        {business.address && <p className="whitespace-pre-line text-neutral-600">{business.address}</p>}
        <p className="text-neutral-600">{[business.email, business.phone].filter(Boolean).join(" · ")}</p>
        {business.gstin && <p className="text-neutral-600">GSTIN: {business.gstin}</p>}
        {business.pan && <p className="text-neutral-600">PAN: {business.pan}</p>}
        {iec && <p className="text-neutral-600">IEC: {iec}</p>}
      </div>
      <div className="text-right">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a8794c]">{title}</p>
        <p className="mt-1 text-lg font-semibold text-neutral-900">{number}</p>
        {children}
      </div>
    </header>
  );
}

function Stamp({ tone, children }: { tone: "good" | "bad"; children: ReactNode }) {
  const cls = tone === "good" ? "border-emerald-600 text-emerald-700" : "border-red-600 text-red-700";
  return <p className={`mt-2 inline-block rounded border px-2 py-0.5 text-xs font-semibold ${cls}`}>{children}</p>;
}

function PartyBlock({ label, client, placeOfSupply }: { label: string; client: InvoiceParty; placeOfSupply?: string }) {
  return (
    <section className="flex flex-wrap justify-between gap-4 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">{label}</p>
        <p className="mt-1 font-semibold text-neutral-900">{client.company || client.name}</p>
        {client.company && <p>{client.name}</p>}
        {client.address && <p className="whitespace-pre-line text-neutral-600">{client.address}</p>}
        {client.email && <p className="text-neutral-600">{client.email}</p>}
        {client.gstin && <p className="text-neutral-600">GSTIN: {client.gstin}</p>}
      </div>
      {placeOfSupply && (
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Place of supply</p>
          <p className="mt-1 text-neutral-800">{placeLabel(placeOfSupply)}</p>
        </div>
      )}
    </section>
  );
}

function LinesTable({ items, currency }: { items: LineItem[]; currency: BillingCurrency }) {
  const showSac = items.some((item) => item.sac);
  const fmt = (value: number) => formatMoney(value, currency);
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-y border-neutral-300 text-left text-xs uppercase tracking-wider text-neutral-500">
          <th className="py-2 pr-2 font-semibold">#</th>
          <th className="py-2 pr-2 font-semibold">Description</th>
          {showSac && <th className="py-2 pr-2 font-semibold">SAC</th>}
          <th className="py-2 pr-2 text-right font-semibold">Qty</th>
          <th className="py-2 pr-2 text-right font-semibold">Rate</th>
          <th className="py-2 text-right font-semibold">Amount</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={index} className="border-b border-neutral-100 align-top">
            <td className="py-3 pr-2 text-neutral-500">{index + 1}</td>
            <td className="py-3 pr-2 whitespace-pre-line">{item.description}</td>
            {showSac && <td className="py-3 pr-2 text-neutral-600">{item.sac}</td>}
            <td className="py-3 pr-2 text-right">{item.qty}</td>
            <td className="py-3 pr-2 text-right">{fmt(item.rateInr)}</td>
            <td className="py-3 text-right">{fmt(item.qty * item.rateInr)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TotalsBlock({ doc, currency }: { doc: Pick<Invoice, "items" | "gstMode" | "gstRate">; currency: BillingCurrency }) {
  const totals = invoiceTotals(doc);
  const fmt = (value: number) => formatMoney(value, currency);
  return (
    <div className="ml-auto mt-4 w-full max-w-xs space-y-1">
      <Row label="Subtotal" value={fmt(totals.subtotal)} />
      {doc.gstMode === "igst" && <Row label={`IGST @ ${doc.gstRate}%`} value={fmt(totals.igst)} />}
      {doc.gstMode === "cgst_sgst" && (
        <>
          <Row label={`CGST @ ${doc.gstRate / 2}%`} value={fmt(totals.cgst)} />
          <Row label={`SGST @ ${doc.gstRate / 2}%`} value={fmt(totals.sgst)} />
        </>
      )}
      {doc.gstMode === "export_lut" && <Row label="IGST (export under LUT)" value={fmt(0)} />}
      <div className="flex justify-between border-t border-neutral-300 pt-2 text-base font-semibold text-neutral-900">
        <span>Total ({currency})</span>
        <span>{fmt(totals.total)}</span>
      </div>
    </div>
  );
}

function PaymentBlock({ business, reference, foreign }: { business: InvoiceBusiness; reference: string; foreign?: ForeignAccount | null }) {
  const domestic = Boolean(business.upiId || business.accountNumber);
  const intl = foreign && (foreign.account || foreign.swift) ? foreign : null;
  if (!domestic && !intl) return null;
  return (
    <section className="mt-8 rounded-lg bg-neutral-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">How to pay</p>
      {intl ? (
        <div className="mt-1 space-y-0.5">
          {intl.beneficiary && <p>Beneficiary: <b>{intl.beneficiary}</b></p>}
          {intl.bank && <p>Bank: {intl.bank}{intl.swift && ` · SWIFT ${intl.swift}`}</p>}
          {intl.account && <p>Account / IBAN: {intl.account}{intl.routing && ` · Routing / sort code ${intl.routing}`}</p>}
          {intl.address && <p className="whitespace-pre-line text-neutral-600">{intl.address}</p>}
          {intl.notes && <p className="whitespace-pre-line text-neutral-600">{intl.notes}</p>}
        </div>
      ) : (
        <>
          {business.upiId && <p className="mt-1">UPI: <b>{business.upiId}</b></p>}
          {business.accountNumber && (
            <p className="mt-1">
              Bank transfer: {business.accountName} · A/c {business.accountNumber} · IFSC {business.ifsc} {business.bankName && `· ${business.bankName}`}
            </p>
          )}
        </>
      )}
      <p className="mt-1 text-neutral-500">Please quote {reference} as the payment reference.</p>
    </section>
  );
}

function Signatory({ business }: { business: InvoiceBusiness }) {
  return (
    <div className="mt-10 flex justify-end">
      <div className="w-56 text-center">
        <p className="text-neutral-700">For {business.legalName || business.businessName}</p>
        <div className="mt-10 border-t border-neutral-400 pt-1 text-xs text-neutral-600">Authorised signatory</div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-neutral-700">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
