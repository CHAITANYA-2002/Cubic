import { useState, type FormEvent } from "react";
import { LEAD_SOURCES } from "@shared/crm";
import { BILLING_CURRENCIES } from "@shared/money";
import { ACCOUNT_STAGES, CLIENT_DEFAULTS, type Client, type ClientInput } from "@shared/os";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { Actions, dangerButton, Field, FormError, inputClass, primaryButton } from "../ui";
import { AccountPicker } from "./AccountPicker";

export const blankAccount = (stage: ClientInput["stage"] = "Client"): ClientInput => ({
  name: "",
  company: "",
  email: "",
  phone: "",
  gstin: "",
  address: "",
  notes: "",
  ...CLIENT_DEFAULTS,
  stage,
});

const toDraft = ({ id: _id, portalToken: _token, createdAt: _c, updatedAt: _u, ...rest }: Client): ClientInput => rest;

/** Create or edit an account. Delete is owner/admin only and refused while it has deals, projects or invoices. */
export function AccountForm({ account, onClose, onDeleted = onClose, stage }: { account: Client | null; onClose: () => void; onDeleted?: () => void; stage?: ClientInput["stage"] }) {
  const me = useMe();
  const [draft, setDraft] = useState<ClientInput>(account ? toDraft(account) : blankAccount(stage));
  const set = <K extends keyof ClientInput>(key: K, value: ClientInput[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((body: ClientInput) => (account ? osFetch("PATCH", `/api/os/clients/${account.id}`, body) : osFetch("POST", "/api/os/clients", body)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/clients/${account?.id}`));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: onClose });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company"><input value={draft.company} onChange={(e) => set("company", e.target.value)} className={inputClass} /></Field>
        <Field label="Main contact name"><input required minLength={2} value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Stage">
          <select value={draft.stage} onChange={(e) => set("stage", e.target.value as ClientInput["stage"])} className={inputClass}>{ACCOUNT_STAGES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Source">
          <select value={draft.source} onChange={(e) => set("source", e.target.value)} className={inputClass}>
            <option value="">—</option>
            {LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
        <Field label="Phone"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
        <Field label="Website"><input value={draft.website} onChange={(e) => set("website", e.target.value)} className={inputClass} placeholder="acme.in" /></Field>
        <Field label="Domain" hint="Blank = taken from the website or a business email"><input value={draft.domain} onChange={(e) => set("domain", e.target.value.toLowerCase())} className={inputClass} /></Field>
        <Field label="Country (ISO code)"><input maxLength={2} value={draft.country} onChange={(e) => set("country", e.target.value.toUpperCase())} className={inputClass} /></Field>
        <Field label="GST state code" hint="Two digits, e.g. 08"><input maxLength={2} value={draft.stateCode} onChange={(e) => set("stateCode", e.target.value.replace(/\D/g, ""))} className={inputClass} /></Field>
        <Field label="Industry"><input value={draft.industry} onChange={(e) => set("industry", e.target.value)} className={inputClass} /></Field>
        <Field label="Size"><input value={draft.size} onChange={(e) => set("size", e.target.value)} className={inputClass} placeholder="1-10, 11-50…" /></Field>
        <Field label="Billing currency">
          <select value={draft.currency} onChange={(e) => set("currency", e.target.value as ClientInput["currency"])} className={inputClass}>{BILLING_CURRENCIES.map((cur) => <option key={cur}>{cur}</option>)}</select>
        </Field>
        <Field label="Referred by"><AccountPicker label="Referred by" value={draft.referredByClientId} onChange={(id) => set("referredByClientId", id)} only={["Client", "Partner"]} /></Field>
        <Field label="Client GSTIN" hint="Needed on B2B tax invoices"><input value={draft.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} className={inputClass} /></Field>
      </div>
      {draft.stage === "Partner" && <Field label="Partner terms"><textarea rows={2} value={draft.partnerTerms} onChange={(e) => set("partnerTerms", e.target.value)} className={inputClass} placeholder="Referral fee, what they send us, what we send them" /></Field>}
      <Field label="Billing address"><textarea rows={3} value={draft.address} onChange={(e) => set("address", e.target.value)} className={inputClass} /></Field>
      <Field label="Notes"><textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {account && isAdminRole(me.role) && (
          <button type="button" onClick={() => confirm("Delete this account?") && remove.mutate(undefined, { onSuccess: onDeleted })} className={dangerButton}>Delete</button>
        )}
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save account"}</button>
      </Actions>
    </form>
  );
}
