import { useState, type FormEvent } from "react";
import { OUTREACH_STATUSES, todayIso } from "@shared/os";
import type { TargetRow } from "@shared/outreach";
import { ApiError, osFetch, useOsMutation } from "@/lib/os-api";
import { AssigneeSelect } from "../parts";
import { Actions, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";

type Draft = {
  company: string; website: string; industry: string; size: string; city: string; country: string;
  buyerName: string; buyerRole: string; email: string; phone: string; linkedin: string;
  observedTrigger: string; wedgeService: string; warmth: number; researchedOn: string;
  outreachStatus: (typeof OUTREACH_STATUSES)[number]; notes: string; assignedTo: number | null;
};

const fromTarget = (t: TargetRow): Draft => ({
  company: t.company || t.name, website: t.website, industry: t.industry, size: t.size, city: t.address, country: t.country,
  buyerName: t.contact?.name ?? "", buyerRole: t.contact?.role ?? "", email: t.contact?.email ?? "", phone: t.contact?.phone ?? "", linkedin: t.contact?.linkedin ?? "",
  observedTrigger: t.observedTrigger, wedgeService: t.wedgeService, warmth: t.warmth, researchedOn: t.researchedOn,
  outreachStatus: t.outreachStatus, notes: t.notes, assignedTo: t.assignedTo,
});

const blank = (me: number): Draft => ({
  company: "", website: "", industry: "", size: "", city: "", country: "IN", buyerName: "", buyerRole: "", email: "", phone: "", linkedin: "",
  observedTrigger: "", wedgeService: "", warmth: 5, researchedOn: todayIso(), outreachStatus: "Researched", notes: "", assignedTo: me,
});

/** Add or edit a target account and its buyer contact. A likely duplicate asks before saving again. */
export function TargetForm({ target, meId, onClose }: { target: TargetRow | null; meId: number; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(target ? fromTarget(target) : blank(meId));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((force: boolean) =>
    target ? osFetch("PATCH", `/api/os/targets/${target.id}`, draft) : osFetch("POST", "/api/os/targets", { ...draft, force }),
  );
  const duplicate = save.error instanceof ApiError && save.error.status === 409;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(false, { onSuccess: onClose });
  };
  const text = (key: keyof Draft, label: string, props: Record<string, unknown> = {}) => (
    <Field label={label}><input value={String(draft[key] ?? "")} onChange={(e) => set(key, e.target.value as never)} className={inputClass} {...props} /></Field>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {text("company", "Company", { required: true, minLength: 2 })}
        {text("website", "Website", { placeholder: "acme.in" })}
        {text("industry", "Industry")}
        {text("size", "Size", { placeholder: "11-50" })}
        {text("city", "City")}
        {text("country", "Country (2 letters)", { maxLength: 2, pattern: "[A-Za-z]{2}" })}
        {text("buyerName", "Buyer name")}
        {text("buyerRole", "Buyer role")}
        {text("email", "Buyer email", { type: "email" })}
        {text("phone", "Buyer phone")}
        {text("linkedin", "LinkedIn")}
        {text("wedgeService", "Wedge service", { placeholder: "The one service that fits them" })}
        <Field label="Warmth (0-10)"><input type="number" min={0} max={10} value={draft.warmth} onChange={(e) => set("warmth", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Researched on"><input type="date" value={draft.researchedOn} onChange={(e) => set("researchedOn", e.target.value)} className={inputClass} /></Field>
        <Field label="Status">
          <select value={draft.outreachStatus} onChange={(e) => set("outreachStatus", e.target.value as Draft["outreachStatus"])} className={inputClass}>
            {OUTREACH_STATUSES.map((s) => <option key={s} value={s}>{s || "—"}</option>)}
          </select>
        </Field>
        <Field label="Owner"><AssigneeSelect value={draft.assignedTo} onChange={(id) => set("assignedTo", id)} /></Field>
      </div>
      <Field label="Observed trigger" hint="One specific, verifiable thing about them. Without it, do not contact.">
        <textarea rows={2} value={draft.observedTrigger} onChange={(e) => set("observedTrigger", e.target.value)} className={inputClass} />
      </Field>
      <Field label="Notes"><textarea rows={2} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error} />
      <Actions>
        {duplicate && !target && <button type="button" onClick={() => save.mutate(true, { onSuccess: onClose })} className={ghostButton}>Save anyway</button>}
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : target ? "Save" : "Add target"}</button>
      </Actions>
    </form>
  );
}
