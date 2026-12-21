import { useQuery } from "@tanstack/react-query";
import type { ActivityFeed, ClientDocument, RecurringRule, SearchHit } from "@shared/extras";
import { osFetch } from "./os-api";

export const useClientDocuments = (clientId: number) =>
  useQuery({ queryKey: ["os", "documents", clientId], queryFn: () => osFetch<ClientDocument[]>("GET", `/api/os/clients/${clientId}/documents`) });

export const useRecurringRules = (enabled = true) =>
  useQuery({ queryKey: ["os", "recurring"], queryFn: () => osFetch<RecurringRule[]>("GET", "/api/os/invoices/recurring"), enabled });

export const searchOs = (q: string) => osFetch<{ hits: SearchHit[] }>("GET", `/api/os/search?q=${encodeURIComponent(q)}`);

/** Polls the activity feed every minute. The window is the last 7 days; "seen" is kept per browser. */
export const useActivity = () =>
  useQuery({
    queryKey: ["os", "activity"],
    queryFn: () => osFetch<ActivityFeed>("GET", "/api/os/activity"),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

const SEEN_KEY = "cubic-os-seen-activity";
export const loadSeen = (): string => {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
};
export const saveSeen = (iso: string) => {
  try {
    localStorage.setItem(SEEN_KEY, iso);
  } catch {
    /* private mode: the badge just resets */
  }
};
