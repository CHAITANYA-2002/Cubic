import { useQuery } from "@tanstack/react-query";
import type { AccountDetail, AccountRow, AccountTimelineEntry, Contact, CrmConflict } from "@shared/accounts";
import type { ACCOUNT_STAGES } from "@shared/os";
import { announceAuth, ApiError, osFetch } from "./os-api";

// Sales CRM (M1) API: accounts, contacts, deal stats, and the 409 codes the UI branches on.

/** A refusal with a machine-readable code (use_win, capacity, duplicate…) plus its extra fields. */
export class CrmApiError extends ApiError {
  constructor(
    status: number,
    message: string,
    readonly conflict: CrmConflict | null,
  ) {
    super(status, message);
  }
}

/** osFetch, except that a JSON error body with a `code` survives as CrmApiError.conflict. */
export async function crmFetch<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    announceAuth(false);
    throw new ApiError(401, "Session expired. Sign in again.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const message = data.message ?? `Request failed (${res.status})`;
    throw new CrmApiError(res.status, data.field ? `${message} (${data.field})` : message, typeof data.code === "string" ? (data as CrmConflict) : null);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const conflictOf = (error: unknown): CrmConflict | null => (error instanceof CrmApiError ? error.conflict : null);

export type AccountStageFilter = (typeof ACCOUNT_STAGES)[number] | "all";
export type DealStats = { winRate90: number; won90: number; lost90: number; open: number };

export const useAccounts = (stage: AccountStageFilter = "all") =>
  useQuery({ queryKey: ["os", "accounts", stage], queryFn: () => osFetch<AccountRow[]>("GET", `/api/os/accounts?stage=${encodeURIComponent(stage)}`) });

export const useAccount = (id: number | null) =>
  useQuery({ queryKey: ["os", "account", id], queryFn: () => osFetch<AccountDetail>("GET", `/api/os/accounts/${id}`), enabled: id !== null });

export const useAccountTimeline = (id: number | null) =>
  useQuery({ queryKey: ["os", "account-timeline", id], queryFn: () => osFetch<AccountTimelineEntry[]>("GET", `/api/os/accounts/${id}/timeline`), enabled: id !== null });

export const useContacts = (clientId: number | null) =>
  useQuery({ queryKey: ["os", "contacts", clientId], queryFn: () => osFetch<Contact[]>("GET", `/api/os/clients/${clientId}/contacts`), enabled: clientId !== null });

export const useDealStats = () => useQuery({ queryKey: ["os", "deal-stats"], queryFn: () => osFetch<DealStats>("GET", "/api/os/deals/stats") });

/** Marks a deal won. On a capacity warning it asks once, then retries with the confirmation. */
export async function winDeal(id: number): Promise<unknown> {
  try {
    return await crmFetch("POST", `/api/os/deals/${id}/win`, {});
  } catch (error) {
    const conflict = conflictOf(error);
    if (conflict?.code !== "capacity") throw error;
    if (!window.confirm(`${conflict.message}\n\nOK = win it and start the project anyway.`)) return null;
    return crmFetch("POST", `/api/os/deals/${id}/win`, { confirmOverCapacity: true });
  }
}
