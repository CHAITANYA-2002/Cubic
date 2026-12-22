import { useQuery } from "@tanstack/react-query";
import { useSearch } from "wouter";
import type {
  CarePlansResponse,
  CareReport,
  ComplianceCalendar,
  ComplianceItemView,
  ComplianceProfile,
  FilingView,
  PortalTicket,
  RenewalView,
  TicketView,
} from "@shared/care";
import { osFetch } from "./os-api";

// M5 client API: care plans, tickets, renewals, compliance. Every key starts with "os" so the shared
// useOsMutation refresh covers it.

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value === undefined || value === "" ? [] : [[key, String(value)]])));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const useCarePlans = (clientId?: number) =>
  useQuery({ queryKey: ["os", "care-plans", clientId ?? "all"], queryFn: () => osFetch<CarePlansResponse>("GET", `/api/os/care-plans${query({ clientId })}`) });

export const useCareReport = (planId: number | null, month: string) =>
  useQuery({
    queryKey: ["os", "care-report", planId, month],
    queryFn: () => osFetch<CareReport>("GET", `/api/os/care-plans/${planId}/report${query({ month })}`),
    enabled: planId !== null,
  });

export const useTickets = (filter: { clientId?: number; open?: boolean } = {}) =>
  useQuery({
    queryKey: ["os", "tickets", filter.clientId ?? "all", filter.open ? "open" : "any"],
    queryFn: () => osFetch<TicketView[]>("GET", `/api/os/tickets${query({ clientId: filter.clientId, open: filter.open ? 1 : undefined })}`),
  });

export const useTicket = (id: number | null) =>
  useQuery({ queryKey: ["os", "ticket", id], queryFn: () => osFetch<TicketView>("GET", `/api/os/tickets/${id}`), enabled: id !== null, retry: false });

export const useRenewals = (clientId?: number) =>
  useQuery({ queryKey: ["os", "renewals", clientId ?? "all"], queryFn: () => osFetch<RenewalView[]>("GET", `/api/os/renewals${query({ clientId })}`) });

export const useSubscriptions = () =>
  useQuery({ queryKey: ["os", "subscriptions"], queryFn: () => osFetch<RenewalView[]>("GET", "/api/os/compliance/subscriptions") });

export const useComplianceCalendar = (from?: string, to?: string) =>
  useQuery({ queryKey: ["os", "compliance-calendar", from ?? "", to ?? ""], queryFn: () => osFetch<ComplianceCalendar>("GET", `/api/os/compliance/calendar${query({ from, to })}`) });

export const useComplianceItems = () => useQuery({ queryKey: ["os", "compliance-items"], queryFn: () => osFetch<ComplianceItemView[]>("GET", "/api/os/compliance/items") });

export const useFilings = () => useQuery({ queryKey: ["os", "compliance-filings"], queryFn: () => osFetch<FilingView[]>("GET", "/api/os/compliance/filings") });

export const useComplianceProfile = () =>
  useQuery({ queryKey: ["os", "compliance-profile"], queryFn: () => osFetch<{ profile: ComplianceProfile; gstinSet: boolean }>("GET", "/api/os/compliance/profile") });

/** The `?view=` sub-section, used by bell and Desk links such as /admin/care?view=assets. */
export function useViewParam<T extends string>(allowed: readonly T[], fallback: T): T {
  const value = new URLSearchParams(useSearch()).get("view") ?? "";
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

// ---- public portal (no session; token-gated)

async function portalFetch<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? "Request failed");
  return data as T;
}

export const portalTicketsUrl = (token: string) => `/api/portal/${encodeURIComponent(token)}/tickets`;

export const usePortalTickets = (token: string) =>
  useQuery({ queryKey: ["portal", token, "tickets"], queryFn: () => portalFetch<PortalTicket[]>("GET", portalTicketsUrl(token)), retry: false });

export const raisePortalTicket = (token: string, body: { title: string; body: string; name: string }) => portalFetch<PortalTicket>("POST", portalTicketsUrl(token), body);
