import { useState, type FormEvent } from "react";
import { addDays, deriveGstMode, FX_STALE_DAYS, fxAgeDays, invoiceTaxError, placeOfSupply } from "@shared/billing";
import { BILLING_CURRENCIES, toInr, type BillingCurrency } from "@shared/money";
import { GST_MODES, invoiceTotals, todayIso, type Client, type Invoice, type InvoiceInput, type LineItem } from "@shared/os";
import { useBillingInfo, type BillingInfo } from "@/lib/billing-api";
import { osFetch, useOsMutation, useOsState, type OsState } from "@/lib/os-api";
import { Actions, dangerButton, Empty, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { gstLabels, money, stateOptions } from "./labels";

const QUOTE_TERMS =
  "Fixed price. Payment: 40% to start, 30% at the midpoint milestone, 30% on delivery. Scope changes are re-quoted in writing. This quote is valid for 14 days.";

type Props = {
  invoice: Invoice | null;
  kind: Invoice["kind"];
  /** Prefill for a new document, e.g. from a deal. */
  initial?: Partial<InvoiceInput>;
  onClose: () => void;
  onSaved?: (saved: Invoice) => void;
};

type Derived = { gstMode: InvoiceInput["gstMode"]; placeOfSupply: string };

function deriveFor(client: Client | undefined, info: BillingInfo): Derived | null {
  if (!client) return null;
  const ctx = { clientCountry: client.country, clientState: client.stateCode };
  return { gstMode: deriveGstMode({ registered: Boolean(info.gstin), businessState: info.businessState, ...ctx }), placeOfSupply: placeOfSupply(ctx) };
}

const rateOf = (info: BillingInfo, currency: BillingCurrency) => (currency === "INR" ? 1 : info.fx[currency] || 1);

function blankDraft(kind: Invoice["kind"], state: OsState, info: BillingInfo, initial: Partial<InvoiceInput> = {}): InvoiceInput {
  const issue = todayIso();
  const client = state.clients.find((c) => c.id === (initial.clientId ?? state.clients[0]?.id));
  const currency = initial.currency ?? client?.currency ?? "INR";
  const derived = deriveFor(client, info);
  return {
    kind,
    clientId: client?.id ?? 0,
    projectId: null,
    issueDate: issue,
    dueDate: addDays(issue, kind === "quote" ? 14 : info.paymentTermsDays),
    items: [{ description: "", qty: 1, rateInr: 0, sac: info.billing.defaultSac }],
    gstMode: derived?.gstMode ?? "none",
    gstRate: 18,
    status: "Draft",
    paidDate: "",
    notes: kind === "quote" ? QUOTE_TERMS : "",
    dealId: null,
    milestoneId: "",
    currency,
    fxToInr: rateOf(info, currency),
    placeOfSupply: derived?.placeOfSupply ?? "",
    cancelReason: "",
    ...(Object.fromEntries(Object.entries(initial).filter(([, value]) => value !== undefined)) as Partial<InvoiceInput>),
  };
}

export function InvoiceForm(props: Props) {
  const { data: state } = useOsState();
  const { data: info, error } = useBillingInfo();
  if (error) return <FormError error={error} />;
  if (!state || !info) return <p className="t-muted">Loading…</p>;
  if (state.clients.length === 0) return <Empty>Add an account first.</Empty>;
  return <InvoiceFormBody {...props} state={state} info={info} />;
}

function InvoiceFormBody({ invoice, kind, initial, onClose, onSaved, state, info }: Props & { state: OsState; info: BillingInfo }) {
  // A draft not yet snapshotted (rate 1 in a foreign currency) shows the current rate from Settings.
  const [draft, setDraft] = useState<InvoiceInput>(invoice ? { ...invoice, fxToInr: invoice.currency !== "INR" && invoice.fxToInr === 1 ? rateOf(info, invoice.currency) : invoice.fxToInr } : blankDraft(kind, state, info, initial));
  const set = <K extends keyof InvoiceInput>(key: K, value: InvoiceInput[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((body: InvoiceInput) => (invoice ? osFetch<Invoice>("PATCH", `/api/os/invoices/${invoice.id}`, body) : osFetch<Invoice>("POST", "/api/os/invoices", body)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/invoices/${invoice!.id}`));
  const client = state.clients.find((c) => c.id === draft.clientId);
  const derived = deriveFor(client, info);

  const chooseClient = (id: number) => {
    const next = state.clients.find((c) => c.id === id);
    const d = deriveFor(next, info);
    const currency = next?.currency ?? draft.currency;
    setDraft({ ...draft, clientId: id, projectId: null, currency, fxToInr: rateOf(info, currency), ...(d ?? {}) });
  };
  const chooseCurrency = (currency: BillingCurrency) => {
    const taxed = draft.gstMode === "igst" || draft.gstMode === "cgst_sgst";
    setDraft({ ...draft, currency, fxToInr: rateOf(info, currency), gstMode: currency !== "INR" && taxed ? (info.gstin ? "export_lut" : "none") : draft.gstMode });
  };
  // Issuing snapshots today's rate: a saved draft's rate the user has not edited here is refreshed.
  const chooseStatus = (status: InvoiceInput["status"]) => {
    const stale = status === "Sent" && invoice !== null && draft.fxToInr === invoice.fxToInr;
    setDraft({ ...draft, status, ...(stale ? { fxToInr: rateOf(info, draft.currency) } : {}) });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    save.mutate(draft, { onSuccess: (saved) => (onSaved ? onSaved(saved) : onClose()) });
  };
  const deletable = invoice && (invoice.kind === "quote" || !invoice.number);

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account">
          <select value={draft.clientId} onChange={(e) => chooseClient(Number(e.target.value))} className={inputClass}>
            {state.clients.map((c) => <option key={c.id} value={c.id}>{c.company || c.name}{c.stage !== "Client" ? ` (${c.stage})` : ""}</option>)}
          </select>
        </Field>
        <Field label="Project (optional)">
          <select value={draft.projectId ?? ""} onChange={(e) => set("projectId", e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">—</option>
            {state.projects.filter((p) => p.clientId === draft.clientId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Issue date"><input type="date" required value={draft.issueDate} onChange={(e) => set("issueDate", e.target.value)} className={inputClass} /></Field>
        <Field label={draft.kind === "quote" ? "Valid until" : "Due date"}><input type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputClass} /></Field>
        <CurrencyFields draft={draft} info={info} onCurrency={chooseCurrency} onRate={(rate) => set("fxToInr", rate)} />
        <Field label="GST head">
          <select value={draft.gstMode} onChange={(e) => set("gstMode", e.target.value as InvoiceInput["gstMode"])} className={inputClass}>
            {GST_MODES.map((m) => <option key={m} value={m}>{gstLabels[m]}</option>)}
          </select>
        </Field>
        {(draft.gstMode === "igst" || draft.gstMode === "cgst_sgst") && (
          <Field label="GST rate (%)"><input type="number" min={0} max={28} step="any" value={draft.gstRate} onChange={(e) => set("gstRate", Number(e.target.value))} className={inputClass} /></Field>
        )}
        <Field label="Place of supply">
          <select value={draft.placeOfSupply} onChange={(e) => set("placeOfSupply", e.target.value)} className={inputClass}>
            <option value="">Derive from the account</option>
            {stateOptions.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select value={draft.status} onChange={(e) => chooseStatus(e.target.value as InvoiceInput["status"])} className={inputClass}>
            <option value="Draft">Draft (not sent yet)</option>
            <option value="Sent">{draft.kind === "invoice" ? "Sent (issue and number it now)" : "Sent to the client"}</option>
          </select>
        </Field>
      </div>
      <TaxWarnings draft={draft} client={client} derived={derived} info={info} onUseDerived={() => derived && setDraft({ ...draft, ...derived })} />
      <LineItemsEditor items={draft.items} defaultSac={info.billing.defaultSac} currency={draft.currency} onChange={(items) => set("items", items)} />
      <TotalsBox draft={draft} />
      <Field label="Notes / terms"><textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {deletable && <button type="button" onClick={() => confirm("Delete this document?") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save"}</button>
      </Actions>
    </form>
  );
}

function CurrencyFields({ draft, info, onCurrency, onRate }: { draft: InvoiceInput; info: BillingInfo; onCurrency: (c: BillingCurrency) => void; onRate: (rate: number) => void }) {
  const age = fxAgeDays(info.fx.updatedAt, todayIso());
  const foreign = draft.currency !== "INR";
  const unset = foreign && !info.fx[draft.currency as Exclude<BillingCurrency, "INR">];
  return (
    <>
      <Field label="Currency">
        <select value={draft.currency} onChange={(e) => onCurrency(e.target.value as BillingCurrency)} className={inputClass}>
          {BILLING_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      {foreign && (
        <Field label={`Rate (₹ per 1 ${draft.currency})`} hint={unset ? "No rate set in Settings → Billing & GST" : age !== null && age > FX_STALE_DAYS ? `Settings rate is ${age} days old` : "Snapshot when the invoice is issued"}>
          <input type="number" min={0.0001} step="any" value={draft.fxToInr} onChange={(e) => onRate(Number(e.target.value))} className={inputClass} />
        </Field>
      )}
    </>
  );
}

function TaxWarnings({ draft, client, derived, info, onUseDerived }: { draft: InvoiceInput; client: Client | undefined; derived: Derived | null; info: BillingInfo; onUseDerived: () => void }) {
  const taxError = invoiceTaxError({ kind: draft.kind, currency: draft.currency, gstMode: draft.gstMode, issueDate: draft.issueDate || todayIso(), gstin: info.gstin, lutArn: info.billing.lutArn, lutFy: info.billing.lutFy });
  const missingState = client && client.country === "IN" && !client.stateCode && Boolean(info.gstin);
  const overridden = derived && derived.gstMode !== draft.gstMode;
  if (!taxError && !missingState && !overridden) return null;
  return (
    <div className="space-y-1 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
      {taxError && <p>{taxError}</p>}
      {missingState && <p>This account has no GST state code, so the head is a guess. Set it on the account to derive CGST+SGST or IGST correctly.</p>}
      {overridden && (
        <p>
          For this account the derived head is <b>{gstLabels[derived.gstMode]}</b>; you have overridden it.{" "}
          <button type="button" onClick={onUseDerived} className="underline">Use the derived head</button>
        </p>
      )}
    </div>
  );
}

function LineItemsEditor({ items, defaultSac, currency, onChange }: { items: LineItem[]; defaultSac: string; currency: BillingCurrency; onChange: (items: LineItem[]) => void }) {
  const setItem = (index: number, change: Partial<LineItem>) => onChange(items.map((item, i) => (i === index ? { ...item, ...change } : item)));
  return (
    <Field label={`Line items (rates in ${currency})`}>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_90px_70px_120px_auto]">
            <input required value={item.description} onChange={(e) => setItem(index, { description: e.target.value })} className={inputClass} placeholder="Description" />
            <input value={item.sac ?? ""} onChange={(e) => setItem(index, { sac: e.target.value.replace(/\D/g, "").slice(0, 8) })} className={inputClass} placeholder="SAC" aria-label="SAC code" />
            <input type="number" min={0.01} step="any" value={item.qty} onChange={(e) => setItem(index, { qty: Number(e.target.value) })} className={inputClass} aria-label="Quantity" />
            <input type="number" min={0} value={item.rateInr} onChange={(e) => setItem(index, { rateInr: Number(e.target.value) })} className={inputClass} aria-label={`Rate in ${currency}`} />
            <button type="button" disabled={items.length === 1} onClick={() => onChange(items.filter((_, i) => i !== index))} className="px-2 text-sm text-red-300 disabled:opacity-30" aria-label="Remove line">✕</button>
          </div>
        ))}
        <button type="button" onClick={() => onChange([...items, { description: "", qty: 1, rateInr: 0, sac: defaultSac }])} className={ghostButton}>+ Line</button>
      </div>
    </Field>
  );
}

function TotalsBox({ draft }: { draft: InvoiceInput }) {
  const totals = invoiceTotals(draft);
  return (
    <div className="ml-auto max-w-xs space-y-1 text-sm">
      <p className="flex justify-between t-muted"><span>Subtotal</span><span>{money(totals.subtotal, draft.currency)}</span></p>
      {totals.igst > 0 && <p className="flex justify-between t-muted"><span>IGST</span><span>{money(totals.igst, draft.currency)}</span></p>}
      {totals.cgst > 0 && <p className="flex justify-between t-muted"><span>CGST + SGST</span><span>{money(totals.cgst + totals.sgst, draft.currency)}</span></p>}
      <p className="flex justify-between font-semibold t-primary"><span>Total</span><span>{money(totals.total, draft.currency)}</span></p>
      {draft.currency !== "INR" && <p className="flex justify-between text-xs t-muted"><span>≈ INR at {draft.fxToInr}</span><span>{money(toInr(totals.total, draft.fxToInr))}</span></p>}
    </div>
  );
}
