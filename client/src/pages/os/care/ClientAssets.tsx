import { useMemo, useState } from "react";
import type { RenewalView } from "@shared/care";
import { useRenewals } from "@/lib/care-api";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { Badge, Empty, FormError, ghostButton, Modal, Panel, primaryButton, Stat } from "../ui";
import { daysLeft, dueLabel, dueTone, money, useSeesMoney } from "./parts";
import { RenewalForm } from "./RenewalForm";

type Filter = "due" | "active" | "all";

export const CYCLE_SHORT: Record<RenewalView["cycle"], string> = { monthly: "/mo", quarterly: "/qtr", annual: "/yr", "one-off": " once" };

function RenewedButton({ renewal }: { renewal: RenewalView }) {
  const renew = useOsMutation(() => osFetch("POST", `/api/os/renewals/${renewal.id}/renewed`, {}));
  if (renewal.cycle === "one-off" || renewal.status !== "Active") return null;
  return (
    <span className="flex flex-col items-end">
      <button onClick={() => renew.mutate(undefined)} disabled={renew.isPending} className={ghostButton} title="Roll the date forward one cycle">Renewed</button>
      <FormError error={renew.error} />
    </span>
  );
}

export function AssetRow({ renewal, onEdit, showClient = true }: { renewal: RenewalView; onEdit: () => void; showClient?: boolean }) {
  const seesMoney = useSeesMoney();
  const days = renewal.status === "Active" ? daysLeft(renewal.nextRenewal) : null;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <button onClick={onEdit} className="min-w-0 flex-1 text-left t-primary">
        {renewal.name} <span className="t-muted">· {renewal.kind}</span>
        <span className="block truncate text-xs t-muted">
          {[showClient ? renewal.clientName : "", renewal.provider, `owner ${renewal.accountOwner}`, `paid by ${renewal.billedTo}`, renewal.vaultRef && `vault: ${renewal.vaultRef}`].filter(Boolean).join(" · ")}
        </span>
      </button>
      {seesMoney && renewal.amount > 0 && <span className="t-secondary">{money(renewal.amount, renewal.currency)}{CYCLE_SHORT[renewal.cycle]}</span>}
      <span className="w-28 text-right text-xs t-muted">{formatDate(renewal.nextRenewal)}</span>
      {renewal.status === "Active" ? <Badge tone={dueTone(days)}>{dueLabel(days)}</Badge> : <Badge>{renewal.status}</Badge>}
      {!renewal.autoRenew && renewal.status === "Active" && <Badge tone="warn">Manual</Badge>}
      <RenewedButton renewal={renewal} />
    </li>
  );
}

const matches = (renewal: RenewalView, filter: Filter) => {
  if (filter === "all") return true;
  if (renewal.status !== "Active") return false;
  if (filter === "active") return true;
  const days = daysLeft(renewal.nextRenewal);
  return days !== null && days <= 30;
};

/** Client assets: domains, hosting, SSL, email, SaaS, analytics, repos, with renewal dates. */
export function ClientAssetsSection() {
  const { data: rows = [], isLoading } = useRenewals();
  const [filter, setFilter] = useState<Filter>("due");
  const [editing, setEditing] = useState<RenewalView | "new" | null>(null);
  const shown = useMemo(() => rows.filter((row) => matches(row, filter)), [rows, filter]);
  const active = rows.filter((row) => row.status === "Active");
  const due30 = active.filter((row) => matches(row, "due"));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Tracked assets" value={active.length} />
        <Stat label="Due in 30 days" value={due30.length} tone={due30.length ? "warn" : "default"} />
        <Stat label="Manual renewals" value={active.filter((row) => !row.autoRenew).length} hint="Auto-renew off" />
      </div>
      <Panel
        title="Client assets"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {([["due", "Due in 30 days"], ["active", "Active"], ["all", "All"]] as const).map(([value, label]) => (
              <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className="filter-pill">{label}</button>
            ))}
            <button onClick={() => setEditing("new")} className={primaryButton}>Add asset</button>
          </div>
        }
      >
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : shown.length === 0 ? (
          <Empty>{filter === "due" ? "Nothing renews in the next 30 days." : "No client assets yet."}</Empty>
        ) : (
          <ul className="divide-y divide-white/5">{shown.map((row) => <AssetRow key={row.id} renewal={row} onEdit={() => setEditing(row)} />)}</ul>
        )}
      </Panel>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add client asset" : "Edit client asset"} wide>
        {editing !== null && <RenewalForm register="asset" renewal={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
