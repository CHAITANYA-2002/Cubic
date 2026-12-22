import { useState } from "react";
import type { ChecklistItem } from "@shared/os";
import { CHECKLIST_LABELS, CHECKLIST_SECTIONS, looksLikeSecret, type ChecklistSection } from "@shared/delivery";
import { newLocalId, osFetch, useOsMutation } from "@/lib/os-api";
import { useChecklists } from "@/lib/delivery-api";
import { Actions, Badge, FormError, ghostButton, inputClass, primaryButton } from "../ui";

const HINTS: Record<ChecklistSection, string> = {
  kickoff: "No work starts before a signed SOW and the deposit. Active is refused until both are ticked or a payment is recorded.",
  clientOwes: "Everything the client owes you, with dates. Shown to the client in their portal as \"Waiting on you\".",
  dod: "Ship only when every line is true.",
  handover: "Record only where each thing lives: a password-manager entry name or a link. Never paste a password or key.",
  close: "The day of delivery and the week after.",
};

function ItemRow({ item, section, onChange, onRemove }: { item: ChecklistItem; section: ChecklistSection; onChange: (next: ChecklistItem) => void; onRemove: () => void }) {
  const secret = looksLikeSecret(item.ref ?? "") || looksLikeSecret(item.label);
  return (
    <li className="space-y-1 py-2">
      <div className="flex items-center gap-3">
        <input type="checkbox" checked={item.done} onChange={(e) => onChange({ ...item, done: e.target.checked })} aria-label={`Done: ${item.label}`} />
        <input value={item.label} onChange={(e) => onChange({ ...item, label: e.target.value })} className={`${inputClass} flex-1 ${item.done ? "line-through opacity-60" : ""}`} aria-label="Item" />
        {section === "clientOwes" && <input type="date" value={item.due ?? ""} onChange={(e) => onChange({ ...item, due: e.target.value })} className={`${inputClass} !w-40`} aria-label="Due" />}
        <button type="button" onClick={onRemove} className="px-2 text-sm text-red-300" aria-label={`Remove ${item.label}`}>✕</button>
      </div>
      {section === "handover" && (
        <input value={item.ref ?? ""} onChange={(e) => onChange({ ...item, ref: e.target.value })} className={`${inputClass} ml-7`} placeholder="Where it lives: 1Password entry name or a link" aria-label="Where it lives" />
      )}
      {secret && <p className="ml-7 text-xs text-red-300">This looks like a secret. Store it in your password manager and record only the entry name.</p>}
    </li>
  );
}

function SectionEditor({ projectId, section, items }: { projectId: number; section: ChecklistSection; items: ChecklistItem[] }) {
  const [draft, setDraft] = useState(items);
  const save = useOsMutation(() => osFetch("PATCH", `/api/os/projects/${projectId}/checklists`, { section, items: draft }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(items);
  const done = draft.filter((item) => item.done).length;
  return (
    <div className="space-y-3">
      <p className="text-xs t-muted">{HINTS[section]} · {done}/{draft.length} done</p>
      <ul className="divide-y divide-white/5">
        {draft.map((item) => (
          <ItemRow key={item.id} item={item} section={section} onChange={(next) => setDraft(draft.map((x) => (x.id === item.id ? next : x)))} onRemove={() => setDraft(draft.filter((x) => x.id !== item.id))} />
        ))}
      </ul>
      <button type="button" onClick={() => setDraft([...draft, { id: newLocalId(), label: "New item", done: false }])} className={ghostButton}>+ Item</button>
      <FormError error={save.error} />
      <Actions>
        <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate(undefined)} className={primaryButton}>{save.isPending ? "Saving…" : "Save checklist"}</button>
      </Actions>
    </div>
  );
}

/** Kickoff, client owes us, definition of done, handover and close. One section is saved at a time. */
export function Checklists({ projectId }: { projectId: number }) {
  const { data, isLoading } = useChecklists(projectId);
  const [section, setSection] = useState<ChecklistSection>("kickoff");
  if (isLoading || !data) return <p className="text-sm t-muted">Loading…</p>;
  const { gate } = data;
  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-3 text-sm ${gate.ok ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-200" : "border-amber-500/20 bg-amber-500/5 text-amber-200"}`}>
        {gate.ok
          ? gate.hasPayment
            ? "Kickoff gate open: a payment is recorded."
            : "Kickoff gate open: SOW signed and deposit received."
          : `Kickoff gate closed. Missing: ${gate.missing.join(", ")}.`}
      </div>
      <div className="flex flex-wrap gap-2" role="tablist">
        {CHECKLIST_SECTIONS.map((key) => {
          const open = data.checklists[key].filter((item) => !item.done).length;
          return (
            <button key={key} role="tab" aria-selected={section === key} aria-pressed={section === key} onClick={() => setSection(key)} className="filter-pill">
              {CHECKLIST_LABELS[key]} {open > 0 && <Badge>{open}</Badge>}
            </button>
          );
        })}
      </div>
      <SectionEditor key={`${section}-${JSON.stringify(data.checklists[section])}`} projectId={projectId} section={section} items={data.checklists[section]} />
    </div>
  );
}
