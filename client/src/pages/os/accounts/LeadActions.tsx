import { useState, type FormEvent } from "react";
import { LEAD_CLOSE_REASONS, LEAD_SOURCES, type LeadSource } from "@shared/crm";
import type { Lead } from "@shared/os";
import { crmFetch } from "@/lib/crm-api";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { Actions, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { AccountPicker } from "./AccountPicker";

type CloseReason = (typeof LEAD_CLOSE_REASONS)[number];
// Duplicate and Referred out have their own actions (Merge, Decline and refer).
const MANUAL_REASONS = LEAD_CLOSE_REASONS.filter((reason) => reason !== "Duplicate" && reason !== "Referred out");

/** Closing a lead needs a reason: Qualified, Disqualified, No response or Spam. */
export function CloseLeadForm({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const [reason, setReason] = useState<CloseReason | "">("");
  const [note, setNote] = useState("");
  const close = useOsMutation(() => osFetch("PATCH", `/api/admin/submissions/${lead.id}`, { status: "Closed", closeReason: reason, closeNote: note }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    close.mutate(undefined, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Why close it">
          <select required value={reason} onChange={(e) => setReason(e.target.value as CloseReason)} className={inputClass}>
            <option value="">Pick a reason…</option>
            {MANUAL_REASONS.map((value) => <option key={value}>{value}</option>)}
          </select>
        </Field>
        <Field label="Note"><input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} className={inputClass} /></Field>
      </div>
      <FormError error={close.error} />
      <Actions>
        <button type="button" onClick={onDone} className={ghostButton}>Cancel</button>
        <button disabled={!reason || close.isPending} className={primaryButton}>Close lead</button>
      </Actions>
    </form>
  );
}

/** "Decline and refer to partner": closes the lead as Referred out and logs it on the partner. */
export function ReferForm({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const [partnerClientId, setPartner] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const refer = useOsMutation(() => osFetch("POST", `/api/os/leads/${lead.id}/refer`, { partnerClientId, note }));
  return (
    <div className="space-y-3 rounded-xl border border-white/10 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Partner" hint="Accounts at stage Partner"><AccountPicker label="Partner" value={partnerClientId} onChange={setPartner} only={["Partner"]} /></Field>
        <Field label="Note"><input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="Why they are a better fit" /></Field>
      </div>
      <FormError error={refer.error} />
      <Actions>
        <button type="button" onClick={onDone} className={ghostButton}>Cancel</button>
        <button type="button" disabled={!partnerClientId || refer.isPending} onClick={() => refer.mutate(undefined, { onSuccess: onDone })} className={primaryButton}>Refer and close</button>
      </Actions>
    </div>
  );
}

/** Folds one of two matching leads into the other; history, tasks, calls, chats and deals move across. */
export function MergeBox({ lead, other, onMerged }: { lead: Lead; other: Lead; onMerged: (survivorId: number) => void }) {
  const merge = useOsMutation(({ from, into }: { from: number; into: number }) => crmFetch("POST", `/api/os/leads/${from}/merge`, { intoId: into }));
  const run = (from: number, into: number) => confirm(`Merge lead #${from} into #${into}? #${from} will be closed as a duplicate.`) && merge.mutate({ from, into }, { onSuccess: () => onMerged(into) });
  return (
    <div className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm">
      <p className="t-secondary">
        Possible duplicate of <span className="t-primary">#{other.id} {other.name}</span> ({[other.email, other.phone].filter(Boolean).join(" · ")}, {other.status}).
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={merge.isPending} onClick={() => run(lead.id, other.id)} className={ghostButton}>Merge this into #{other.id}</button>
        <button type="button" disabled={merge.isPending} onClick={() => run(other.id, lead.id)} className={ghostButton}>Merge #{other.id} into this</button>
      </div>
      <FormError error={merge.error} />
    </div>
  );
}

type ContactDraft = { name: string; email: string; phone: string; company: string; service: string; source: LeadSource; referredByClientId: number | null };

const asSource = (value: string): LeadSource => (LEAD_SOURCES.includes(value as LeadSource) ? (value as LeadSource) : "Other");

/** Edit the lead's contact fields (fix a typo'd email, add the company, set who referred them). */
export function LeadContactForm({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const [draft, setDraft] = useState<ContactDraft>({ name: lead.name, email: lead.email, phone: lead.phone, company: lead.company, service: lead.service, source: asSource(lead.source), referredByClientId: lead.referredByClientId });
  const set = <K extends keyof ContactDraft>(key: K, value: ContactDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((body: ContactDraft) => osFetch("PATCH", `/api/admin/submissions/${lead.id}`, body));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input required minLength={2} value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Company"><input value={draft.company} onChange={(e) => set("company", e.target.value)} className={inputClass} /></Field>
        <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
        <Field label="Phone / WhatsApp"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
        <Field label="Service wanted"><input value={draft.service} onChange={(e) => set("service", e.target.value)} className={inputClass} /></Field>
        <Field label="Source">
          <select value={draft.source} onChange={(e) => set("source", e.target.value as LeadSource)} className={inputClass}>{LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Referred by"><AccountPicker label="Referred by" value={draft.referredByClientId} onChange={(id) => set("referredByClientId", id)} only={["Client", "Partner"]} /></Field>
      </div>
      <FormError error={save.error} />
      <Actions>
        <button type="button" onClick={onDone} className={ghostButton}>Cancel</button>
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save details"}</button>
      </Actions>
    </form>
  );
}
