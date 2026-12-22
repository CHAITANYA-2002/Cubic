import { useState, type FormEvent } from "react";
import { RENEWAL_BILLED_TO, RENEWAL_CYCLES, RENEWAL_KINDS, RENEWAL_OWNERS, RENEWAL_STATUSES, type RenewalInput, type RenewalView } from "@shared/care";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { Actions, dangerButton, Field, FormError, inputClass, primaryButton } from "../ui";
import { ClientSelect, CurrencySelect, ProjectSelect, useSeesMoney } from "./parts";

export type Register = "asset" | "subscription";

const BASE: Record<Register, string> = { asset: "/api/os/renewals", subscription: "/api/os/compliance/subscriptions" };

const blank = (register: Register): RenewalInput => ({
  clientId: null,
  projectId: null,
  kind: register === "asset" ? "Domain" : "SaaS",
  name: "",
  provider: "",
  url: "",
  accountOwner: register === "asset" ? "Client" : "CubicTech",
  billedTo: register === "asset" ? "Client" : "CubicTech",
  currency: "INR",
  amount: 0,
  cycle: "annual",
  nextRenewal: "",
  autoRenew: true,
  paymentLabel: "",
  vaultRef: "",
  cancelUrl: "",
  status: "Active",
  notes: "",
});

const withoutMeta = ({ id: _i, createdAt: _c, updatedAt: _u, clientName: _n, ...rest }: RenewalView): RenewalInput => rest;

/** Add or edit a client asset or one of the firm's own subscriptions. Labels only: never secrets. */
export function RenewalForm({ register, renewal, onClose }: { register: Register; renewal: RenewalView | null; onClose: () => void }) {
  const seesMoney = useSeesMoney();
  const [draft, setDraft] = useState<RenewalInput>(renewal ? withoutMeta(renewal) : blank(register));
  const set = <K extends keyof RenewalInput>(key: K, value: RenewalInput[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const url = renewal ? `${BASE[register]}/${renewal.id}` : BASE[register];
  const save = useOsMutation(() => osFetch(renewal ? "PATCH" : "POST", url, draft));
  const remove = useOsMutation(() => osFetch("DELETE", url));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {register === "asset" && (
          <>
            <Field label="Account"><ClientSelect value={draft.clientId} onChange={(id) => setDraft((prev) => ({ ...prev, clientId: id, projectId: null }))} /></Field>
            <Field label="Project (optional)"><ProjectSelect clientId={draft.clientId} value={draft.projectId} onChange={(id) => set("projectId", id)} /></Field>
          </>
        )}
        <Field label="Name"><input required minLength={2} maxLength={120} value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} placeholder={register === "asset" ? "example.com" : "Figma Professional"} /></Field>
        <Field label="Kind"><select value={draft.kind} onChange={(e) => set("kind", e.target.value as RenewalInput["kind"])} className={inputClass}>{RENEWAL_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Provider"><input maxLength={120} value={draft.provider} onChange={(e) => set("provider", e.target.value)} className={inputClass} /></Field>
        <Field label="Link" hint="Site, dashboard or console URL"><input type="url" maxLength={300} value={draft.url} onChange={(e) => set("url", e.target.value)} className={inputClass} placeholder="https://" /></Field>
        <Field label="Account owned by"><select value={draft.accountOwner} onChange={(e) => set("accountOwner", e.target.value as RenewalInput["accountOwner"])} className={inputClass}>{RENEWAL_OWNERS.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Paid by"><select value={draft.billedTo} onChange={(e) => set("billedTo", e.target.value as RenewalInput["billedTo"])} className={inputClass}>{RENEWAL_BILLED_TO.map((o) => <option key={o}>{o}</option>)}</select></Field>
        {seesMoney && (
          <>
            <Field label="Amount per cycle"><input type="number" min={0} value={draft.amount || ""} onChange={(e) => set("amount", Number(e.target.value))} className={inputClass} /></Field>
            <Field label="Currency"><CurrencySelect value={draft.currency} onChange={(value) => set("currency", value)} /></Field>
          </>
        )}
        <Field label="Cycle"><select value={draft.cycle} onChange={(e) => set("cycle", e.target.value as RenewalInput["cycle"])} className={inputClass}>{RENEWAL_CYCLES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Next renewal"><input type="date" value={draft.nextRenewal} onChange={(e) => set("nextRenewal", e.target.value)} className={inputClass} /></Field>
        <Field label="Payment method label" hint="A label like “Company card”. Never a card or account number."><input maxLength={60} value={draft.paymentLabel} onChange={(e) => set("paymentLabel", e.target.value)} className={inputClass} /></Field>
        <Field label="Password manager entry" hint="The entry's name only. Never the password."><input maxLength={120} value={draft.vaultRef} onChange={(e) => set("vaultRef", e.target.value)} className={inputClass} /></Field>
        <Field label="Cancel link"><input type="url" maxLength={300} value={draft.cancelUrl} onChange={(e) => set("cancelUrl", e.target.value)} className={inputClass} placeholder="https://" /></Field>
        <Field label="Status"><select value={draft.status} onChange={(e) => set("status", e.target.value as RenewalInput["status"])} className={inputClass}>{RENEWAL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <label className="flex items-center gap-2 text-sm t-secondary"><input type="checkbox" checked={draft.autoRenew} onChange={(e) => set("autoRenew", e.target.checked)} /> Renews automatically</label>
      <Field label="Notes"><textarea rows={2} maxLength={2000} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {renewal && <button type="button" onClick={() => confirm(`Delete ${renewal.name}? This cannot be undone.`) && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button disabled={save.isPending || (register === "asset" && !draft.clientId)} className={primaryButton}>Save</button>
      </Actions>
    </form>
  );
}
