import { useCallback, useEffect, useState } from "react";
import type { AuditEntry } from "@shared/reports";
import { fetchAudit, useAuditFacets, type AuditFilters } from "@/lib/reports-api";
import { istDateTime, useTeam } from "@/lib/workspace-api";
import { CsvButton } from "../reports/parts";
import { Badge, Empty, Field, FormError, ghostButton, inputClass, Panel } from "../ui";

const tone = (action: string) =>
  action.startsWith("auth.login_failed") || action === "auth.lockout" || action === "record.delete" ? "bad" : action.includes("payment_details") || action === "auth.new_device" ? "warn" : action === "auth.login" ? "good" : "default";

/** Compact "field: before → after" lines for the keys that changed. */
function changes(entry: AuditEntry): string[] {
  const parse = (text: string): Record<string, unknown> => {
    try {
      const value: unknown = JSON.parse(text || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : { value };
    } catch {
      return {};
    }
  };
  const before = parse(entry.before);
  const after = parse(entry.after);
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  const show = (v: unknown) => (v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v).slice(0, 80) : String(v));
  return keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).slice(0, 8).map((k) => (k in before ? `${k}: ${show(before[k])} → ${show(after[k])}` : `${k}: ${show(after[k])}`));
}

function Filters({ value, onChange }: { value: AuditFilters; onChange: (next: AuditFilters) => void }) {
  const { data: team = [] } = useTeam();
  const { data: facets } = useAuditFacets();
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Field label="Person">
        <select value={value.userId ?? ""} onChange={(e) => onChange({ ...value, userId: e.target.value ? Number(e.target.value) : undefined })} className={inputClass}>
          <option value="">Everyone</option>
          {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </Field>
      <Field label="Record type">
        <select value={value.entity ?? ""} onChange={(e) => onChange({ ...value, entity: e.target.value || undefined })} className={inputClass}>
          <option value="">All</option>
          {facets?.entities.map((entity) => <option key={entity} value={entity}>{entity}</option>)}
        </select>
      </Field>
      <Field label="Action">
        <select value={value.action ?? ""} onChange={(e) => onChange({ ...value, action: e.target.value || undefined })} className={inputClass}>
          <option value="">All</option>
          {facets?.actions.map((action) => <option key={action} value={action}>{action}</option>)}
        </select>
      </Field>
      <Field label="From"><input type="date" value={value.from ?? ""} onChange={(e) => onChange({ ...value, from: e.target.value || undefined })} className={inputClass} /></Field>
      <Field label="To"><input type="date" value={value.to ?? ""} onChange={(e) => onChange({ ...value, to: e.target.value || undefined })} className={inputClass} /></Field>
    </div>
  );
}

/** Owner-only audit log: who did what, when, from which (hashed) network. Kept for two years. */
export default function AuditView() {
  const [filters, setFilters] = useState<AuditFilters>({});
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (append: boolean, before?: number) => {
    setBusy(true);
    setError(null);
    try {
      const page = await fetchAudit(filters, before);
      setEntries((current) => (append ? [...current, ...page.entries] : page.entries));
      setNext(page.nextBefore);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }, [filters]);

  useEffect(() => {
    load(false);
  }, [load]);

  const csv = (
    <CsvButton
      filename="cubic-audit-log.csv"
      header={["When (UTC)", "Person", "Action", "Record", "Id", "Network", "Before", "After"]}
      rows={entries.map((e) => [e.at, e.userName, e.action, e.entity, e.entityId, e.ipHash, e.before, e.after])}
    />
  );
  return (
    <div className="space-y-6">
      <header>
        <p className="label mb-2">Admin</p>
        <h1 className="text-3xl t-primary">Audit log</h1>
        <p className="mt-2 text-sm t-muted">Money, permission, sign-in and delete actions. Networks are shown as a short hash, never the IP. Rows older than two years are removed.</p>
      </header>
      <Panel><Filters value={filters} onChange={setFilters} /></Panel>
      <Panel title={`${entries.length}${next ? "+" : ""} entries`} action={csv}>
        <FormError error={error} />
        {entries.length === 0 && !busy ? <Empty>Nothing recorded for these filters.</Empty> : (
          <ul className="divide-y divide-white/5">
            {entries.map((entry) => (
              <li key={entry.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={tone(entry.action)}>{entry.action}</Badge>
                  <span className="t-primary">{entry.userName || "System"}</span>
                  {entry.entity && <span className="text-xs t-muted">{entry.entity}{entry.entityId ? ` #${entry.entityId}` : ""}</span>}
                  <span className="ml-auto text-xs t-muted">{istDateTime(entry.at)}{entry.ipHash ? ` · net ${entry.ipHash.slice(0, 6)}` : ""}</span>
                </div>
                {changes(entry).map((line) => <p key={line} className="mt-1 break-words font-mono text-[11px] t-muted">{line}</p>)}
              </li>
            ))}
          </ul>
        )}
        {next && <div className="pt-4 text-center"><button disabled={busy} onClick={() => load(true, next)} className={ghostButton}>{busy ? "Loading…" : "Load older"}</button></div>}
      </Panel>
    </div>
  );
}
