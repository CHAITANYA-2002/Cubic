import { useState, type FormEvent } from "react";
import { ADVANCE_TAX_MODES, ENTITY_TYPES, GST_SCHEMES, type ComplianceItemView, type ComplianceProfile } from "@shared/care";
import { useComplianceItems, useComplianceProfile } from "@/lib/care-api";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { Actions, Badge, Empty, Field, FormError, inputClass, Modal, Panel, primaryButton } from "../ui";

const ADVANCE_LABELS: Record<ComplianceProfile["advanceTax"], string> = { quarterly: "Quarterly instalments", presumptive: "Presumptive: single instalment (15 Mar)", none: "None" };
const SCHEME_LABELS: Record<ComplianceProfile["gstScheme"], string> = { monthly: "Monthly filer", qrmp: "QRMP (quarterly)" };

function ProfileForm({ profile, gstinSet }: { profile: ComplianceProfile; gstinSet: boolean }) {
  const [draft, setDraft] = useState<ComplianceProfile>(profile);
  const set = <K extends keyof ComplianceProfile>(key: K, value: ComplianceProfile[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => osFetch("PUT", "/api/os/compliance/profile", draft));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Entity type" hint="Company filings (AOC-4, MGT-7, DIR-3 KYC) apply to a private limited company or OPC">
          <select value={draft.entityType} onChange={(e) => set("entityType", e.target.value as ComplianceProfile["entityType"])} className={inputClass}>{ENTITY_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        </Field>
        <Field label="GST scheme">
          <select value={draft.gstScheme} onChange={(e) => set("gstScheme", e.target.value as ComplianceProfile["gstScheme"])} className={inputClass} disabled={!draft.gstRegistered}>{GST_SCHEMES.map((s) => <option key={s} value={s}>{SCHEME_LABELS[s]}</option>)}</select>
        </Field>
        <Field label="Advance tax">
          <select value={draft.advanceTax} onChange={(e) => set("advanceTax", e.target.value as ComplianceProfile["advanceTax"])} className={inputClass}>{ADVANCE_TAX_MODES.map((m) => <option key={m} value={m}>{ADVANCE_LABELS[m]}</option>)}</select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-5 text-sm t-secondary">
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.gstRegistered} onChange={(e) => set("gstRegistered", e.target.checked)} /> GST registered{gstinSet ? " (GSTIN is set)" : ""}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.deductsTds} onChange={(e) => set("deductsTds", e.target.checked)} /> Deducts TDS</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={draft.exportsServices} onChange={(e) => set("exportsServices", e.target.checked)} /> Exports services</label>
      </div>
      <FormError error={save.error} />
      <Actions><button disabled={save.isPending} className={primaryButton}>{save.isSuccess ? "Saved" : "Save profile"}</button></Actions>
    </form>
  );
}

function ItemForm({ item, onClose }: { item: ComplianceItemView; onClose: () => void }) {
  const [active, setActive] = useState(item.active);
  const [leadDays, setLeadDays] = useState(item.leadDays);
  const [notes, setNotes] = useState(item.notes);
  const [schedule, setSchedule] = useState(JSON.stringify(item.schedule));
  const [jsonError, setJsonError] = useState<Error | null>(null);
  const save = useOsMutation((body: unknown) => osFetch("PATCH", `/api/os/compliance/items/${item.id}`, body));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    try {
      const parsed: unknown = JSON.parse(schedule);
      setJsonError(null);
      save.mutate({ active, leadDays, notes, schedule: parsed }, { onSuccess: onClose });
    } catch {
      setJsonError(new Error("The schedule is not valid JSON"));
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="flex items-center gap-2 text-sm t-secondary"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active</label>
      <Field label="Remind this many days ahead"><input type="number" min={0} max={120} value={leadDays} onChange={(e) => setLeadDays(Number(e.target.value))} className={inputClass} /></Field>
      <Field
        label="Schedule"
        hint='{"type":"monthly","day":11} · {"type":"monthly","day":13,"skipQuarterEnd":true} · {"type":"quarterly","day":13} · {"type":"fixed","dates":["07-31"]} · overrides: {"03":"04-30"}'
      >
        <input value={schedule} onChange={(e) => setSchedule(e.target.value)} className={`${inputClass} font-mono`} />
      </Field>
      <Field label="Notes"><input maxLength={400} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} /></Field>
      <FormError error={jsonError || save.error} />
      <Actions><button disabled={save.isPending} className={primaryButton}>Save</button></Actions>
    </form>
  );
}

function scheduleText(item: ComplianceItemView): string {
  const s = item.schedule;
  if (s.type === "monthly") return `Monthly, day ${s.day} of the next month${s.skipQuarterEnd ? " (not quarter-end months)" : ""}${Object.keys(s.overrides ?? {}).length ? " · with overrides" : ""}`;
  if (s.type === "quarterly") return `Quarterly, day ${s.day} after each FY quarter`;
  return `Every year on ${s.dates.join(", ")}`;
}

/** The firm's compliance profile, and every calendar item with its editable defaults. */
export function ComplianceProfileSection() {
  const { data } = useComplianceProfile();
  const { data: items = [] } = useComplianceItems();
  const [editing, setEditing] = useState<ComplianceItemView | null>(null);
  return (
    <div className="space-y-6">
      <Panel title="Compliance profile">
        {data ? <ProfileForm key={JSON.stringify(data.profile)} profile={data.profile} gstinSet={data.gstinSet} /> : <p className="t-muted">Loading…</p>}
      </Panel>
      <Panel title="Calendar items">
        {items.length === 0 ? (
          <Empty>No items.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {items.map((item) => (
              <li key={item.id}>
                <button onClick={() => setEditing(item)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm">
                  <span className="min-w-0 flex-1 t-primary">
                    {item.name}
                    <span className="block truncate text-xs t-muted">{scheduleText(item)} · remind {item.leadDays} d ahead{item.notes && ` · ${item.notes}`}</span>
                  </span>
                  {!item.active ? <Badge>Off</Badge> : item.applies ? <Badge tone="good">Applies</Badge> : <Badge>Not for this profile</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs t-muted">Defaults are general dates for FY 2026-27. Your CA confirms each one; the government also extends dates from time to time.</p>
      </Panel>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing?.name ?? "Item"}>
        {editing && <ItemForm item={editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
