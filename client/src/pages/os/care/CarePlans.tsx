import { useState, type FormEvent } from "react";
import { CARE_PLAN_STATUSES, formatMinutes, type CarePlanInput, type CarePlanView } from "@shared/care";
import { invoiceLabel } from "@shared/os";
import { useCarePlans } from "@/lib/care-api";
import { formatDate, formatInr, osFetch, useOsMutation, useOsState } from "@/lib/os-api";
import { useMe } from "@/lib/workspace-api";
import { Actions, Badge, dangerButton, Empty, Field, FormError, inputClass, Modal, Panel, primaryButton, Stat } from "../ui";
import { ClientSelect, CurrencySelect, money, ProjectSelect, todayIst, useSeesMoney } from "./parts";

type Draft = Omit<CarePlanInput, "clientId"> & { clientId: number | null };

const blank = (): Draft => ({
  clientId: null,
  projectId: null,
  tier: "Care",
  currency: "INR",
  monthlyAmount: 0,
  responseHours: 24,
  includedMinutes: 0,
  startDate: todayIst(),
  renewalDate: "",
  recurringInvoiceId: null,
  status: "Active",
  notes: "",
});

const statusTone = { Active: "good", Paused: "warn", Cancelled: "default" } as const;

function PlanForm({ plan, onClose }: { plan: CarePlanView | null; onClose: () => void }) {
  const { data } = useOsState();
  const [draft, setDraft] = useState<Draft>(plan ? (({ id: _i, createdAt: _c, updatedAt: _u, clientName: _n, ...rest }) => rest)(plan) : blank());
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => (plan ? osFetch("PATCH", `/api/os/care-plans/${plan.id}`, draft) : osFetch("POST", "/api/os/care-plans", draft)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/care-plans/${plan?.id}`));
  const invoices = (data?.invoices ?? []).filter((invoice) => invoice.kind === "invoice" && invoice.clientId === draft.clientId);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account"><ClientSelect value={draft.clientId} onChange={(id) => setDraft((prev) => ({ ...prev, clientId: id, projectId: null, recurringInvoiceId: null }))} /></Field>
        <Field label="Project (optional)"><ProjectSelect clientId={draft.clientId} value={draft.projectId} onChange={(id) => set("projectId", id)} /></Field>
        <Field label="Tier"><input required maxLength={60} value={draft.tier} onChange={(e) => set("tier", e.target.value)} className={inputClass} /></Field>
        <Field label="Status"><select value={draft.status} onChange={(e) => set("status", e.target.value as Draft["status"])} className={inputClass}>{CARE_PLAN_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Monthly amount" hint="Whole units of the plan's currency"><input type="number" min={0} value={draft.monthlyAmount || ""} onChange={(e) => set("monthlyAmount", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Currency"><CurrencySelect value={draft.currency} onChange={(value) => set("currency", value)} /></Field>
        <Field label="First response within (hours)" hint="Starts the SLA clock on each ticket"><input type="number" min={1} max={720} required value={draft.responseHours} onChange={(e) => set("responseHours", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Included minutes per month"><input type="number" min={0} value={draft.includedMinutes || ""} onChange={(e) => set("includedMinutes", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Start date"><input type="date" required value={draft.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Renewal date"><input type="date" value={draft.renewalDate} onChange={(e) => set("renewalDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Recurring invoice" hint="Set monthly repeat on the invoice in Invoices">
          <select value={draft.recurringInvoiceId ?? ""} onChange={(e) => set("recurringInvoiceId", e.target.value ? Number(e.target.value) : null)} className={inputClass} disabled={!draft.clientId}>
            <option value="">None linked</option>
            {invoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoiceLabel(invoice)} · {formatDate(invoice.issueDate)}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Notes"><textarea rows={3} maxLength={2000} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {plan && <button type="button" onClick={() => confirm("Delete this care plan? Its tickets stay, without the plan.") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button disabled={save.isPending || !draft.clientId} className={primaryButton}>Save</button>
      </Actions>
    </form>
  );
}

export function CarePlansSection() {
  const me = useMe();
  const seesMoney = useSeesMoney();
  const admin = me.role === "owner" || me.role === "admin";
  const { data, isLoading } = useCarePlans();
  const [editing, setEditing] = useState<CarePlanView | "new" | null>(null);
  const plans = data?.plans ?? [];
  const active = plans.filter((plan) => plan.status === "Active");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Active plans" value={active.length} />
        {data?.mrr && <Stat label="MRR" value={formatInr(data.mrr.inr)} hint={data.mrr.missingRates.length ? `Set ${data.mrr.missingRates.join(", ")} rate to include all plans` : "Active plans at today's rates"} tone={data.mrr.missingRates.length ? "warn" : "default"} />}
        <Stat label="Included time" value={formatMinutes(active.reduce((sum, plan) => sum + plan.includedMinutes, 0))} hint="Per month, active plans" />
      </div>
      <Panel title="Care plans" action={admin && <button onClick={() => setEditing("new")} className={primaryButton}>Add plan</button>}>
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : plans.length === 0 ? (
          <Empty>No care plans yet.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {plans.map((plan) => (
              <li key={plan.id}>
                <button disabled={!admin} onClick={() => setEditing(plan)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm disabled:cursor-default">
                  <span className="min-w-0 flex-1 t-primary">
                    {plan.clientName} · {plan.tier}
                    <span className="block truncate text-xs t-muted">
                      Reply within {plan.responseHours} h · {formatMinutes(plan.includedMinutes)} included · since {formatDate(plan.startDate)}
                      {plan.renewalDate && ` · renews ${formatDate(plan.renewalDate)}`}
                      {plan.recurringInvoiceId && " · recurring invoice linked"}
                    </span>
                  </span>
                  {seesMoney && <span className="font-semibold t-primary">{money(plan.monthlyAmount, plan.currency)}/mo</span>}
                  <Badge tone={statusTone[plan.status]}>{plan.status}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add care plan" : "Edit care plan"} wide>
        {editing !== null && <PlanForm plan={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
