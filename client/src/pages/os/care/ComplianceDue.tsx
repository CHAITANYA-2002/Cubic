import { useState, type FormEvent } from "react";
import type { DueEntry, RenewalView } from "@shared/care";
import { useComplianceCalendar, useSubscriptions } from "@/lib/care-api";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { Actions, Badge, Empty, Field, FormError, ghostButton, inputClass, Modal, Panel, primaryButton, Stat } from "../ui";
import { daysLeft, dueLabel, todayIst } from "./parts";
import { LogRenewalForm, SubscriptionRow } from "./Subscriptions";

function MarkFiledForm({ entry, onClose }: { entry: DueEntry; onClose: () => void }) {
  const [filedOn, setFiledOn] = useState(todayIst());
  const [reference, setReference] = useState("");
  const file = useOsMutation(() => osFetch("POST", `/api/os/compliance/items/${entry.itemId}/filings`, { period: entry.period, filedOn, reference }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    file.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm t-secondary">{entry.name} · period {entry.period} · due {formatDate(entry.dueDate)}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Filed on"><input type="date" required value={filedOn} onChange={(e) => setFiledOn(e.target.value)} className={inputClass} /></Field>
        <Field label="ARN / challan number"><input maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} /></Field>
      </div>
      <FormError error={file.error} />
      <Actions><button disabled={file.isPending} className={primaryButton}>Mark filed</button></Actions>
    </form>
  );
}

function dueTone(entry: DueEntry): "good" | "bad" | "warn" | "default" {
  if (entry.filing) return "good";
  const days = daysLeft(entry.dueDate) ?? 0;
  if (days < 0) return "bad";
  return days <= entry.leadDays ? "warn" : "default";
}

function DueRow({ entry, onFile }: { entry: DueEntry; onFile: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <span className="min-w-0 flex-1 t-primary">
        {entry.name}
        <span className="block truncate text-xs t-muted">Period {entry.period}{entry.notes && ` · ${entry.notes}`}{entry.filing && ` · filed ${formatDate(entry.filing.filedOn)}${entry.filing.reference ? ` · ${entry.filing.reference}` : ""}`}</span>
      </span>
      <span className="w-28 text-right text-xs t-muted">{formatDate(entry.dueDate)}</span>
      <Badge tone={dueTone(entry)}>{entry.filing ? "Filed" : dueLabel(daysLeft(entry.dueDate))}</Badge>
      {!entry.filing && <button onClick={onFile} className={ghostButton}>Mark filed</button>}
    </li>
  );
}

const soon = (row: RenewalView) => row.status === "Active" && (daysLeft(row.nextRenewal) ?? 999) <= 30;

/** The due list: statutory items (computed from the profile) and the firm's subscriptions due soon. */
export function ComplianceDueSection() {
  const { data, isLoading, error } = useComplianceCalendar();
  const { data: subscriptions = [] } = useSubscriptions();
  const [showFiled, setShowFiled] = useState(false);
  const [filing, setFiling] = useState<DueEntry | null>(null);
  const [renewing, setRenewing] = useState<RenewalView | null>(null);
  const due = data?.due ?? [];
  const open = due.filter((entry) => !entry.filing);
  const overdue = open.filter((entry) => (daysLeft(entry.dueDate) ?? 0) < 0);
  const shown = showFiled ? due : open;
  const renewalsSoon = subscriptions.filter(soon);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Overdue" value={overdue.length} tone={overdue.length ? "warn" : "good"} />
        <Stat label="Due in 30 days" value={open.filter((entry) => { const d = daysLeft(entry.dueDate) ?? 0; return d >= 0 && d <= 30; }).length} />
        <Stat label="Subscriptions renewing" value={renewalsSoon.length} hint="Next 30 days" />
      </div>
      {data && !data.profile.gstRegistered && <p className="text-xs t-muted">GST items are hidden: the profile says not GST-registered (it follows Settings → GSTIN until saved).</p>}
      <Panel
        title="Statutory due list"
        action={<button aria-pressed={showFiled} onClick={() => setShowFiled((value) => !value)} className="filter-pill">Show filed</button>}
      >
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : error ? (
          <FormError error={error} />
        ) : shown.length === 0 ? (
          <Empty>Nothing due in this window.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">{shown.map((entry) => <DueRow key={`${entry.itemId}-${entry.period}`} entry={entry} onFile={() => setFiling(entry)} />)}</ul>
        )}
        {data && <p className="mt-4 text-xs t-muted">Window {formatDate(data.from)} to {formatDate(data.to)}. Defaults are general FY 2026-27 dates; confirm each with your CA and edit them under Profile.</p>}
      </Panel>
      <Panel title="Subscriptions renewing in 30 days">
        {renewalsSoon.length === 0 ? (
          <Empty>No subscriptions renew in the next 30 days.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">{renewalsSoon.map((row) => <SubscriptionRow key={row.id} subscription={row} onEdit={() => setRenewing(row)} onRenew={() => setRenewing(row)} />)}</ul>
        )}
      </Panel>
      <Modal open={filing !== null} onClose={() => setFiling(null)} title="Mark filed">
        {filing && <MarkFiledForm entry={filing} onClose={() => setFiling(null)} />}
      </Modal>
      <Modal open={renewing !== null} onClose={() => setRenewing(null)} title="Log renewal">
        {renewing && <LogRenewalForm subscription={renewing} onClose={() => setRenewing(null)} />}
      </Modal>
    </div>
  );
}
