import { useState, type FormEvent } from "react";
import { daysInStage } from "@shared/accounts";
import { LEAD_SOURCES } from "@shared/crm";
import { BILLING_CURRENCIES, formatMoney } from "@shared/money";
import { DEAL_STAGES, todayIso, type Deal, type DealInput } from "@shared/os";
import { crmFetch } from "@/lib/crm-api";
import { formatInr, osFetch, useOsMutation } from "@/lib/os-api";
import { useMe } from "@/lib/workspace-api";
import { DealQuotes } from "../billing/DealQuotes";
import { SendMenu } from "../outreach/SendMenu";
import { SequenceButton } from "../outreach/SequenceButton";
import { AssigneeSelect, TimelinePanel } from "../parts";
import { Actions, dangerButton, Field, FormError, inputClass, primaryButton } from "../ui";
import { AccountPicker, ContactPicker } from "./AccountPicker";
import { LostFields, WinButton } from "./DealStageControls";

const SERVICES = ["AI Solutions", "Web Applications", "Web Development", "UI/UX Design", "Maintenance & Support", "Digital Marketing", "Diagnostic"];

export type DealDraft = Omit<DealInput, "probability"> & { probability: number | "" };

export const blankDeal = (): DealDraft => ({
  title: "",
  company: "",
  contactName: "",
  email: "",
  phone: "",
  source: "Referral",
  service: "AI Solutions",
  stage: "Lead",
  valueInr: 0,
  probability: "",
  nextAction: "",
  nextActionDate: todayIso(),
  lostReason: "",
  clientId: null,
  leadId: null,
  assignedTo: null,
  notes: "",
  contactId: null,
  referredByClientId: null,
  currency: "INR",
  lostReasonCode: "",
  valueForeign: 0,
});

const toDraft = ({ id: _id, createdAt: _c, updatedAt: _u, wonAt: _w, lostAt: _l, stageChangedAt: _s, fxToInr: _f, ...rest }: Deal): DealDraft => rest;

/** Value in the deal's currency; non-INR deals show the INR equivalent saved at the last save. */
function ValueField({ draft, deal, set }: { draft: DealDraft; deal: Deal | null; set: <K extends keyof DealDraft>(key: K, value: DealDraft[K]) => void }) {
  if (draft.currency === "INR")
    return <Field label="Value (₹)"><input type="number" min={0} value={draft.valueInr} onChange={(e) => set("valueInr", Number(e.target.value))} className={inputClass} /></Field>;
  const saved = deal && deal.currency === draft.currency && deal.valueForeign === draft.valueForeign ? `≈ ${formatInr(deal.valueInr)} at ${deal.fxToInr}` : "INR value is worked out on save from the rate in Settings";
  return <Field label={`Value (${draft.currency})`} hint={saved}><input type="number" min={0} value={draft.valueForeign} onChange={(e) => set("valueForeign", Number(e.target.value))} className={inputClass} /></Field>;
}

/** Create or edit a deal. Won only through the win button; Lost needs a reason code. */
export function DealForm({ deal, hasProject, onClose }: { deal: Deal | null; hasProject: boolean; onClose: () => void }) {
  const me = useMe();
  const [draft, setDraft] = useState<DealDraft>(deal ? toDraft(deal) : blankDeal());
  const set = <K extends keyof DealDraft>(key: K, value: DealDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((body: DealDraft) => {
    const payload = { ...body, probability: body.probability === "" ? undefined : body.probability };
    return deal ? crmFetch("PATCH", `/api/os/deals/${deal.id}`, payload) : crmFetch("POST", "/api/os/deals", payload);
  });
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/deals/${deal?.id}`));
  const won = deal?.stage === "Won";
  const stages = DEAL_STAGES.filter((stage) => stage !== "Won" || won);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: onClose });
  };

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Deal name"><input required value={draft.title} onChange={(e) => set("title", e.target.value)} className={inputClass} placeholder="Acme Logistics — dispatch copilot" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account" hint="Existing account, or create a new prospect">
            <AccountPicker allowNew value={draft.clientId} onChange={(id) => setDraft((prev) => ({ ...prev, clientId: id, contactId: null }))} seed={{ company: draft.company, name: draft.contactName, email: draft.email }} />
          </Field>
          <Field label="Contact at the account"><ContactPicker clientId={draft.clientId} value={draft.contactId} onChange={(id) => set("contactId", id)} /></Field>
          <Field label="Company (as written)"><input value={draft.company} onChange={(e) => set("company", e.target.value)} className={inputClass} /></Field>
          <Field label="Contact person"><input value={draft.contactName} onChange={(e) => set("contactName", e.target.value)} className={inputClass} /></Field>
          <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
          <Field label="Phone"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
          <Field label="Service">
            <select value={draft.service} onChange={(e) => set("service", e.target.value)} className={inputClass}>{SERVICES.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Source">
            <select value={draft.source} onChange={(e) => set("source", e.target.value)} className={inputClass}>
              {[...LEAD_SOURCES, ...(LEAD_SOURCES.includes(draft.source as (typeof LEAD_SOURCES)[number]) ? [] : [draft.source])].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Referred by"><AccountPicker label="Referred by" value={draft.referredByClientId} onChange={(id) => set("referredByClientId", id)} only={["Client", "Partner"]} /></Field>
          <Field label="Stage" hint={won ? "Won deals with a project are closed" : "Use “Mark won” to win"}>
            <select disabled={won && hasProject} value={draft.stage} onChange={(e) => set("stage", e.target.value as DealDraft["stage"])} className={inputClass}>{stages.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Currency">
            <select value={draft.currency} onChange={(e) => set("currency", e.target.value as DealDraft["currency"])} className={inputClass}>{BILLING_CURRENCIES.map((cur) => <option key={cur}>{cur}</option>)}</select>
          </Field>
          <ValueField draft={draft} deal={deal} set={set} />
          <Field label="Probability %" hint="Blank = stage default"><input type="number" min={0} max={100} value={draft.probability} onChange={(e) => set("probability", e.target.value === "" ? "" : Number(e.target.value))} className={inputClass} /></Field>
          <Field label="Next action date"><input type="date" value={draft.nextActionDate} onChange={(e) => set("nextActionDate", e.target.value)} className={inputClass} /></Field>
          <Field label="Owner"><AssigneeSelect value={draft.assignedTo} onChange={(id) => set("assignedTo", id)} /></Field>
        </div>
        <Field label="Next action"><input value={draft.nextAction} onChange={(e) => set("nextAction", e.target.value)} className={inputClass} placeholder="Send proposal v2" /></Field>
        {draft.stage === "Lost" && <LostFields value={draft} onChange={(next) => setDraft((prev) => ({ ...prev, ...next }))} />}
        <Field label="Notes"><textarea rows={4} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
        {deal && <p className="text-xs t-muted">{daysInStage(deal, new Date())} days in {deal.stage}{deal.currency !== "INR" && ` · ${formatMoney(deal.valueForeign, deal.currency)} ≈ ${formatInr(deal.valueInr)}`}</p>}
        <FormError error={save.error || remove.error} />
        <Actions>
          {deal && <button type="button" onClick={() => confirm("Delete this deal?") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
          {deal && <SendMenu entity="deal" id={deal.id} to={{ name: deal.contactName, email: deal.email, phone: deal.phone, company: deal.company }} vars={{ service: deal.service }} />}
          {deal && !won && <SequenceButton entity="deal" id={deal.id} />}
          {deal && !hasProject && <WinButton deal={deal} onWon={onClose} label={won ? "Finish win → start project" : undefined} />}
          <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save deal"}</button>
        </Actions>
      </form>
      {deal && me.areas.includes("invoices") && (
        <div className="mt-6 border-t border-white/10 pt-5">
          <DealQuotes deal={deal} />
        </div>
      )}
      {deal && (
        <div className="mt-6 border-t border-white/10 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] t-muted">History</p>
          <TimelinePanel entity="deal" id={deal.id} />
        </div>
      )}
    </>
  );
}
