import { useQuery } from "@tanstack/react-query";
import type { Task } from "@shared/crm";
import type {
  ChangeRequest,
  ClientDocumentV2,
  DeliverySettings,
  FullChecklists,
  GateResult,
  MilestoneApproval,
  PortalChange,
  PortalDocument,
  PortalOwed,
  PortalViewV2,
  ProjectFlags,
  ProjectMoney,
  TimeEntry,
} from "@shared/delivery";
import { osFetch } from "./os-api";

// Delivery (M4) queries. Keys sit under ["os", …] so every OS mutation refreshes them.

export type ChecklistState = { checklists: FullChecklists; gate: GateResult & { hasPayment: boolean } };

const project = (id: number, part: string) => `/api/os/projects/${id}/${part}`;

export const useProjectFlags = () => useQuery({ queryKey: ["os", "project-flags"], queryFn: () => osFetch<ProjectFlags[]>("GET", "/api/os/projects/flags") });
export const useChecklists = (id: number) => useQuery({ queryKey: ["os", "checklists", id], queryFn: () => osFetch<ChecklistState>("GET", project(id, "checklists")) });
export const useChanges = (id: number) => useQuery({ queryKey: ["os", "changes", id], queryFn: () => osFetch<ChangeRequest[]>("GET", project(id, "changes")) });
export const useApprovals = (id: number) => useQuery({ queryKey: ["os", "approvals", id], queryFn: () => osFetch<MilestoneApproval[]>("GET", project(id, "approvals")) });
export const useProjectTasks = (id: number) => useQuery({ queryKey: ["os", "project-tasks", id], queryFn: () => osFetch<Task[]>("GET", project(id, "tasks")) });
export const useTimeEntries = (id: number) => useQuery({ queryKey: ["os", "time", id], queryFn: () => osFetch<TimeEntry[]>("GET", project(id, "time")) });
export const useProjectMoney = (id: number, enabled: boolean) =>
  useQuery({ queryKey: ["os", "project-money", id], queryFn: () => osFetch<ProjectMoney>("GET", project(id, "money")), enabled });
export const useDeliverySettings = (enabled: boolean) =>
  useQuery({ queryKey: ["os", "delivery-settings"], queryFn: () => osFetch<DeliverySettings>("GET", "/api/os/projects/settings"), enabled });
export const useClientDocumentsV2 = (clientId: number) =>
  useQuery({ queryKey: ["os", "documents", clientId], queryFn: () => osFetch<ClientDocumentV2[]>("GET", `/api/os/clients/${clientId}/documents`) });

// ---- Client portal (public, token in the path, no cookie needed)

export class PortalError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function portalFetch<T>(method: string, token: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/portal/${encodeURIComponent(token)}${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const fallback = res.status === 404 ? "This portal link is invalid or has been reset. Ask CubicTech for a new one." : "Something went wrong. Please try again.";
    throw new PortalError(res.status, data.message ?? fallback);
  }
  return (await res.json()) as T;
}

export const usePortal = (token: string) => useQuery({ queryKey: ["portal", token], queryFn: () => portalFetch<PortalViewV2>("GET", token, ""), retry: false });
export const usePortalChanges = (token: string) => useQuery({ queryKey: ["portal", token, "changes"], queryFn: () => portalFetch<PortalChange[]>("GET", token, "/changes"), retry: false });
export const usePortalDocuments = (token: string) =>
  useQuery({ queryKey: ["portal", token, "documents"], queryFn: () => portalFetch<PortalDocument[]>("GET", token, "/documents"), retry: false });
export const usePortalOwed = (token: string) => useQuery({ queryKey: ["portal", token, "owed"], queryFn: () => portalFetch<PortalOwed[]>("GET", token, "/owed"), retry: false });
