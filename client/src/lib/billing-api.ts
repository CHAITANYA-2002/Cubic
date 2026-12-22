import { useQuery } from "@tanstack/react-query";
import type { Balance, BillingSettings, CreditNote, ForeignAccount, Payment, Statement, TdsGroup } from "@shared/billing";
import type { Gstr1 } from "@shared/billing-gst";
import type { BillingCurrency, Fx } from "@shared/money";
import type { Invoice } from "@shared/os";
import { ApiError, osFetch } from "./os-api";

// M3 Billing: typed hooks over /api/os/billing/*, payments, credit notes and the portal billing routes.
// Admin keys live under ["os", …] so every useOsMutation refreshes them.

export type BillingInfo = { billing: BillingSettings; fx: Fx; gstin: string; businessState: string; paymentTermsDays: number };
export type InvoiceLedger = { payments: Payment[]; creditNotes: CreditNote[]; balance: Balance };
export type PaymentRow = Payment & { invoiceNumber: string; currency: BillingCurrency; fxToInr: number; clientName: string };
export type PaymentRegister = { payments: PaymentRow[]; tds: TdsGroup[] };
export type CreditNoteRow = CreditNote & { invoiceNumber: string; clientName: string };
export type GstReturn = Gstr1 & { period: string; from: string; to: string; gstin: string };
export type PortalStatement = { statement: Statement; receiving: ForeignAccount | null };

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const useBillingInfo = (enabled = true) =>
  useQuery({ queryKey: ["os", "billing", "settings"], queryFn: () => osFetch<BillingInfo>("GET", "/api/os/billing/settings"), enabled });

export const useInvoiceLedger = (id: number | null) =>
  useQuery({ queryKey: ["os", "billing", "ledger", id], queryFn: () => osFetch<InvoiceLedger>("GET", `/api/os/invoices/${id}/payments`), enabled: id !== null });

export const usePaymentRegister = (fy: string, clientId?: number) =>
  useQuery({ queryKey: ["os", "billing", "payments", fy, clientId], queryFn: () => osFetch<PaymentRegister>("GET", `/api/os/payments${query({ fy, clientId })}`) });

export const useCreditNotes = (fy: string) =>
  useQuery({ queryKey: ["os", "billing", "credit-notes", fy], queryFn: () => osFetch<CreditNoteRow[]>("GET", `/api/os/credit-notes${query({ fy })}`) });

export const useStatement = (clientId: number | null, from = "", to = "") =>
  useQuery({
    queryKey: ["os", "billing", "statement", clientId, from, to],
    queryFn: () => osFetch<Statement>("GET", `/api/os/billing/statement/${clientId}${query({ from, to })}`),
    enabled: clientId !== null,
  });

export const useGstReturn = (period: string, enabled: boolean) =>
  useQuery({ queryKey: ["os", "billing", "gst-return", period], queryFn: () => osFetch<GstReturn>("GET", `/api/os/billing/gst-return${query({ period })}`), enabled: enabled && period !== "" });

// ---- Public portal (no session cookie needed; the token is the credential).

async function portalFetch<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.message ?? `Request failed (${res.status})`);
  return data as T;
}

export const decideQuoteInPortal = (token: string, id: number, body: { decision: "Accepted" | "Declined"; name: string }) =>
  portalFetch<Pick<Invoice, "id" | "status" | "decidedAt">>("POST", `/api/portal/${token}/quotes/${id}/decision`, body);

export const usePortalStatement = (token: string) =>
  useQuery({ queryKey: ["portal", token, "statement"], queryFn: () => portalFetch<PortalStatement>("GET", `/api/portal/${token}/statement`), retry: false });
