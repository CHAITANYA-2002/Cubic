import { useState, type FormEvent } from "react";
import type { RenewalView } from "@shared/care";
import { useSubscriptions } from "@/lib/care-api";
import { formatInr, osFetch, useOsMutation } from "@/lib/os-api";
import { Actions, Badge, Empty, Field, FormError, ghostButton, inputClass, Modal, Panel, primaryButton, Stat } from "../ui";
import { CYCLE_SHORT } from "./ClientAssets";
import { daysLeft, dueLabel, dueTone, money, todayIst } from "./parts";
import { RenewalForm } from "./RenewalForm";

/** "Log renewal": books the expense (in INR as charged) and rolls the renewal date forward. */
export function LogRenewalForm({ subscription, onClose }: { subscription: RenewalView; onClose: () => void }) {
  const [date, setDate] = useState(todayIst());
  const [amountInr, setAmountInr] = useState(subscription.currency === "INR" ? subscription.amount : 0);
  const log = useOsMutation(() => osFetch("POST", `/api/os/compliance/subscriptions/${subscription.id}/renewed`, { date, amountInr }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    log.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm t-secondary">
        {subscription.name} · {money(subscription.amount, subscription.currency)}{CYCLE_SHORT[subscription.cycle]}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Paid on"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} /></Field>
        <Field label="Amount charged (₹)" hint={subscription.currency === "INR" ? "Before GST" : "The INR amount on your card or bank statement"}>
          <input type="number" min={0} required value={amountInr || ""} onChange={(e) => setAmountInr(Number(e.target.value))} className={inputClass} />
        </Field>
      </div>
      <p className="text-xs t-muted">Adds an expense and moves the next renewal one cycle past the payment date.</p>
      <FormError error={log.error} />
      <Actions><button disabled={log.isPending} className={primaryButton}>Log renewal</button></Actions>
    </form>
  );
}

export function SubscriptionRow({ subscription, onEdit, onRenew }: { subscription: RenewalView; onEdit: () => void; onRenew: () => void }) {
  const days = subscription.status === "Active" ? daysLeft(subscription.nextRenewal) : null;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <button onClick={onEdit} className="min-w-0 flex-1 text-left t-primary">
        {subscription.name} <span className="t-muted">· {subscription.kind}</span>
        <span className="block truncate text-xs t-muted">{[subscription.provider, subscription.paymentLabel, subscription.autoRenew ? "auto-renews" : "manual renewal"].filter(Boolean).join(" · ")}</span>
      </button>
      {subscription.amount > 0 && <span className="t-secondary">{money(subscription.amount, subscription.currency)}{CYCLE_SHORT[subscription.cycle]}</span>}
      {subscription.status === "Active" ? <Badge tone={dueTone(days)}>{dueLabel(days)}</Badge> : <Badge>{subscription.status}</Badge>}
      {subscription.status === "Active" && <button onClick={onRenew} className={ghostButton}>Log renewal</button>}
    </li>
  );
}

/** Monthly-equivalent spend of active INR subscriptions; foreign ones are counted separately. */
function monthlySpend(rows: RenewalView[]) {
  const perMonth = { monthly: 1, quarterly: 1 / 3, annual: 1 / 12, "one-off": 0 } as const;
  const active = rows.filter((row) => row.status === "Active");
  const inr = active.filter((row) => row.currency === "INR").reduce((sum, row) => sum + row.amount * perMonth[row.cycle], 0);
  return { inr: Math.round(inr), foreign: active.filter((row) => row.currency !== "INR" && row.amount > 0).length };
}

/** CubicTech's own subscriptions (tools, hosting, domains). */
export function SubscriptionsSection() {
  const { data: rows = [], isLoading } = useSubscriptions();
  const [editing, setEditing] = useState<RenewalView | "new" | null>(null);
  const [renewing, setRenewing] = useState<RenewalView | null>(null);
  const spend = monthlySpend(rows);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Active subscriptions" value={rows.filter((row) => row.status === "Active").length} />
        <Stat label="INR per month" value={formatInr(spend.inr)} hint={spend.foreign ? `Plus ${spend.foreign} billed in other currencies` : "Monthly equivalent"} />
        <Stat label="Due in 14 days" value={rows.filter((row) => row.status === "Active" && (daysLeft(row.nextRenewal) ?? 99) <= 14).length} />
      </div>
      <Panel title="Subscriptions" action={<button onClick={() => setEditing("new")} className={primaryButton}>Add subscription</button>}>
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <Empty>No subscriptions tracked yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">{rows.map((row) => <SubscriptionRow key={row.id} subscription={row} onEdit={() => setEditing(row)} onRenew={() => setRenewing(row)} />)}</ul>
        )}
      </Panel>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add subscription" : "Edit subscription"} wide>
        {editing !== null && <RenewalForm register="subscription" renewal={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Modal>
      <Modal open={renewing !== null} onClose={() => setRenewing(null)} title="Log renewal">
        {renewing && <LogRenewalForm subscription={renewing} onClose={() => setRenewing(null)} />}
      </Modal>
    </div>
  );
}
