import { useState } from "react";
import { Link } from "wouter";
import { invoiceLabel, invoiceTotals, todayIso, type Deal, type InvoiceInput } from "@shared/os";
import { useBillingInfo } from "@/lib/billing-api";
import { useOsState } from "@/lib/os-api";
import { recordHref } from "@/lib/record-link";
import { Badge, ghostButton, Modal } from "../ui";
import { InvoiceForm } from "./InvoiceForm";
import { displayStatus, money, statusTone } from "./labels";

/** Prefill for a new quote: the deal's account, currency and value as one line. */
function quoteFromDeal(deal: Deal, defaultSac: string): Partial<InvoiceInput> {
  return {
    clientId: deal.clientId ?? undefined,
    dealId: deal.id,
    currency: deal.currency,
    items: [{ description: deal.service ? `${deal.service}: ${deal.title}` : deal.title, qty: 1, rateInr: deal.currency === "INR" ? deal.valueInr : deal.valueForeign, sac: defaultSac }],
  };
}

/**
 * The deal's latest quote and total, plus "New quote" prefilled from the deal. Mounted by M1 in the deal
 * form, only when me.areas includes "invoices". Every button is type="button" so it never submits that form.
 */
export function DealQuotes({ deal }: { deal: Deal }): JSX.Element | null {
  const { data } = useOsState();
  const { data: info } = useBillingInfo();
  const [creating, setCreating] = useState(false);
  if (!data) return null;
  const quotes = data.invoices.filter((i) => i.kind === "quote" && i.dealId === deal.id).sort((a, b) => b.id - a.id);
  const latest = quotes[0];
  const status = latest ? displayStatus(latest, todayIso()) : null;

  return (
    <div className="rounded-xl border border-white/10 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium t-primary">Quotes</p>
        <button type="button" disabled={!deal.clientId} onClick={() => setCreating(true)} className={`${ghostButton} disabled:opacity-40`} title={deal.clientId ? "" : "Link the deal to an account first"}>
          New quote
        </button>
      </div>
      {latest && status ? (
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <Link href={recordHref("invoices", latest.id)} className="t-secondary hover:underline">{invoiceLabel(latest)}</Link>
          <span className="t-primary">{money(invoiceTotals(latest).total, latest.currency)}</span>
          <Badge tone={statusTone[status]}>{status}</Badge>
          {quotes.length > 1 && <span className="text-xs t-muted">+{quotes.length - 1} earlier</span>}
        </p>
      ) : (
        <p className="mt-2 text-xs t-muted">{deal.clientId ? "No quote yet." : "Link this deal to an account to send a quote."}</p>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title={`New quote: ${deal.title}`} wide>
        {creating && <InvoiceForm invoice={null} kind="quote" initial={quoteFromDeal(deal, info?.billing.defaultSac ?? "")} onClose={() => setCreating(false)} />}
      </Modal>
    </div>
  );
}
