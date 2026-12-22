import { useState, type FormEvent } from "react";
import { FX_STALE_DAYS, fxAgeDays, GST_SCHEMES, type BillingSettings as Billing, type ForeignAccount } from "@shared/billing";
import { todayIso } from "@shared/os";
import type { Fx } from "@shared/money";
import { useBillingInfo, type BillingInfo } from "@/lib/billing-api";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { Actions, Field, FormError, inputClass, Panel, primaryButton } from "../ui";
import { stateOptions } from "./labels";

const FOREIGN_FIELDS: Array<[keyof ForeignAccount, string]> = [
  ["beneficiary", "Beneficiary name"],
  ["bank", "Bank"],
  ["swift", "SWIFT / BIC"],
  ["account", "Account number / IBAN"],
  ["routing", "Routing / sort code"],
];

/** Settings → Billing & GST and the FX rates. Saved separately from the firm settings. */
export function BillingSettings() {
  const { data, error } = useBillingInfo();
  if (error) return <FormError error={error} />;
  if (!data) return <p className="t-muted">Loading billing settings…</p>;
  return (
    <>
      <BillingForm info={data} />
      <FxForm fx={data.fx} />
    </>
  );
}

function BillingForm({ info }: { info: BillingInfo }) {
  const [draft, setDraft] = useState<Billing>(info.billing);
  const [saved, setSaved] = useState(false);
  const save = useOsMutation(() => osFetch<Billing>("PUT", "/api/os/billing/settings", draft));
  const set = <K extends keyof Billing>(key: K, value: Billing[K]) => {
    setSaved(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };
  const setForeign = (key: keyof ForeignAccount, value: string) => set("foreign", { ...draft.foreign, [key]: value });
  const fromGstin = /^\d{2}/.test(info.gstin) ? info.gstin.slice(0, 2) : "";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    save.mutate(undefined, { onSuccess: () => setSaved(true) });
  };

  return (
    <form onSubmit={submit}>
      <Panel title="Billing & GST">
        <p className="mb-4 text-xs t-muted">{info.gstin ? "Used to derive the GST head, the place of supply and the LUT declaration on invoices." : "No GSTIN is set above, so invoices carry no GST. LUT and the GST return switch on once a GSTIN is saved."}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business state" hint={fromGstin ? `Blank = ${fromGstin}, from your GSTIN` : "Your GST state code"}>
            <select value={draft.businessStateCode} onChange={(e) => set("businessStateCode", e.target.value)} className={inputClass}>
              <option value="">{fromGstin ? `From GSTIN (${fromGstin})` : "Not set"}</option>
              {stateOptions.filter((s) => s.code !== "96").map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Default SAC code" hint="Pre-filled on new invoice lines; confirm the code with your CA">
            <input value={draft.defaultSac} onChange={(e) => set("defaultSac", e.target.value.replace(/\D/g, "").slice(0, 8))} className={inputClass} />
          </Field>
          <Field label="GST return scheme">
            <select value={draft.gstScheme} onChange={(e) => set("gstScheme", e.target.value as Billing["gstScheme"])} className={inputClass}>
              {GST_SCHEMES.map((s) => <option key={s} value={s}>{s === "" ? "Not chosen" : s === "monthly" ? "Monthly" : "QRMP (quarterly)"}</option>)}
            </select>
          </Field>
          <Field label="IEC (optional)" hint="Import-export code, printed on export invoices"><input value={draft.iec} onChange={(e) => set("iec", e.target.value)} className={inputClass} /></Field>
          <Field label="LUT ARN" hint="Needed to invoice exports without IGST"><input value={draft.lutArn} onChange={(e) => set("lutArn", e.target.value)} className={inputClass} /></Field>
          <Field label="LUT financial year" hint="e.g. 26-27; exports in another FY are refused"><input value={draft.lutFy} onChange={(e) => set("lutFy", e.target.value)} placeholder="26-27" className={inputClass} /></Field>
        </div>
        <p className="mb-3 mt-6 text-xs font-medium t-secondary">Foreign receiving account (printed on foreign-currency invoices)</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {FOREIGN_FIELDS.map(([key, label]) => (
            <Field key={key} label={label}><input value={draft.foreign[key]} onChange={(e) => setForeign(key, e.target.value)} className={inputClass} /></Field>
          ))}
        </div>
        <div className="mt-4 space-y-4">
          <Field label="Bank address"><textarea rows={2} value={draft.foreign.address} onChange={(e) => setForeign("address", e.target.value)} className={inputClass} /></Field>
          <Field label="Notes (Wise, Payoneer…)"><textarea rows={2} value={draft.foreign.notes} onChange={(e) => setForeign("notes", e.target.value)} className={inputClass} /></Field>
        </div>
        <FormError error={save.error} />
        <Actions><button disabled={save.isPending} className={primaryButton}>{saved ? "Saved ✓" : save.isPending ? "Saving…" : "Save billing settings"}</button></Actions>
      </Panel>
    </form>
  );
}

function FxForm({ fx }: { fx: Fx }) {
  const [draft, setDraft] = useState<Fx>(fx);
  const save = useOsMutation(() => osFetch<Fx>("PUT", "/api/os/fx", draft));
  const age = fxAgeDays(fx.updatedAt, todayIso());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    save.mutate(undefined);
  };
  return (
    <form onSubmit={submit}>
      <Panel title="Exchange rates (₹ per unit)">
        <p className="mb-4 text-xs t-muted">
          Entered by hand; a foreign invoice snapshots the rate when it is issued. 0 means not set, and documents in that currency are refused.{" "}
          {fx.updatedAt ? `Updated ${fx.updatedAt}.` : "Never set."}
        </p>
        {age !== null && age > FX_STALE_DAYS && <p className="mb-4 text-xs text-amber-300">These rates are {age} days old. Update them before issuing foreign invoices.</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          {(["USD", "GBP", "EUR"] as const).map((currency) => (
            <Field key={currency} label={currency}>
              <input type="number" min={0} max={1000} step="any" value={draft[currency]} onChange={(e) => setDraft({ ...draft, [currency]: Number(e.target.value) })} className={inputClass} />
            </Field>
          ))}
        </div>
        <FormError error={save.error} />
        <Actions><button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save rates"}</button></Actions>
      </Panel>
    </form>
  );
}
