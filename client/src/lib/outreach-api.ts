import { useQuery } from "@tanstack/react-query";
import type { ImportKind, ImportResult } from "@shared/csv";
import type { MessageTemplate, OutreachCounters, SequenceDef, SequenceEntity, SequenceRunView, TargetRow } from "@shared/outreach";
import { osFetch } from "./os-api";

// Outreach (M2) endpoints. Query keys sit under "os" so every OS write refreshes them too.

export type TargetsResponse = { targets: TargetRow[]; counters: OutreachCounters };

export const useTargets = () => useQuery({ queryKey: ["os", "targets"], queryFn: () => osFetch<TargetsResponse>("GET", "/api/os/targets") });

export const useTemplates = (enabled = true) =>
  useQuery({ queryKey: ["os", "templates"], queryFn: () => osFetch<MessageTemplate[]>("GET", "/api/os/templates"), enabled, staleTime: 60_000 });

export const useSequences = () => useQuery({ queryKey: ["os", "sequences"], queryFn: () => osFetch<SequenceDef[]>("GET", "/api/os/sequences"), staleTime: Infinity });

/** Runs, optionally for one record. `live` limits to running ones. */
export function useSequenceRuns(filter: { entity?: SequenceEntity; entityId?: number; live?: boolean } = {}, enabled = true) {
  const params = new URLSearchParams();
  if (filter.entity) params.set("entity", filter.entity);
  if (filter.entityId) params.set("entityId", String(filter.entityId));
  if (filter.live) params.set("live", "1");
  const query = params.toString();
  return useQuery({
    queryKey: ["os", "sequence-runs", query],
    queryFn: () => osFetch<SequenceRunView[]>("GET", `/api/os/sequences/runs${query ? `?${query}` : ""}`),
    enabled,
  });
}

export const runImport = (kind: ImportKind, rows: Array<Record<string, string>>, dryRun: boolean) =>
  osFetch<ImportResult>("POST", `/api/os/import/${kind}${dryRun ? "?dryRun=1" : ""}`, { rows });

/** Public booking page, used for {{booking_link}}. */
export const bookingLink = () => `${window.location.origin}/book`;
