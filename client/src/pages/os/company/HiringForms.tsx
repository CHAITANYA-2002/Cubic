import { useState, type FormEvent } from "react";
import {
  CANDIDATE_SOURCES,
  CANDIDATE_STAGES,
  EMPLOYMENT_TYPES,
  OPENING_STATUSES,
  WORK_MODES,
  type Candidate,
  type Opening,
} from "@shared/company";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { useOpenings } from "@/lib/workspace-api";
import { AssigneeSelect } from "../parts";
import { Actions, dangerButton, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";

type OpeningDraft = Omit<Opening, "id" | "createdAt" | "updatedAt">;
const blankOpening = (): OpeningDraft => ({
  title: "",
  team: "",
  type: "Full-time",
  mode: "Remote",
  location: "",
  status: "Open",
  salaryMinInr: 0,
  salaryMaxInr: 0,
  headcount: 1,
  description: "",
  hiringManager: null,
});

export function OpeningForm({ opening, onClose }: { opening: Opening | null; onClose: () => void }) {
  const [draft, setDraft] = useState<OpeningDraft>(opening ?? blankOpening());
  const set = <K extends keyof OpeningDraft>(key: K, value: OpeningDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => (opening ? osFetch("PATCH", `/api/os/openings/${opening.id}`, draft) : osFetch("POST", "/api/os/openings", draft)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/openings/${opening?.id}`));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role title"><input required value={draft.title} onChange={(e) => set("title", e.target.value)} className={inputClass} placeholder="Full-stack developer" /></Field>
        <Field label="Team"><input value={draft.team} onChange={(e) => set("team", e.target.value)} className={inputClass} placeholder="Engineering, Sales, Design…" /></Field>
        <Field label="Type">
          <select value={draft.type} onChange={(e) => set("type", e.target.value as OpeningDraft["type"])} className={inputClass}>{EMPLOYMENT_TYPES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Work mode">
          <select value={draft.mode} onChange={(e) => set("mode", e.target.value as OpeningDraft["mode"])} className={inputClass}>{WORK_MODES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Location"><input value={draft.location} onChange={(e) => set("location", e.target.value)} className={inputClass} placeholder="Jaipur / anywhere in India" /></Field>
        <Field label="Status">
          <select value={draft.status} onChange={(e) => set("status", e.target.value as OpeningDraft["status"])} className={inputClass}>{OPENING_STATUSES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Pay from (₹ / month)"><input type="number" min={0} value={draft.salaryMinInr || ""} onChange={(e) => set("salaryMinInr", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Pay up to (₹ / month)"><input type="number" min={0} value={draft.salaryMaxInr || ""} onChange={(e) => set("salaryMaxInr", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="People to hire"><input type="number" min={1} value={draft.headcount} onChange={(e) => set("headcount", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Hiring manager"><AssigneeSelect value={draft.hiringManager} onChange={(id) => set("hiringManager", id)} label="Hiring manager" /></Field>
      </div>
      <Field label="Job description"><textarea rows={5} value={draft.description} onChange={(e) => set("description", e.target.value)} className={inputClass} placeholder="What they'll own, must-haves, nice-to-haves" /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {opening && <button type="button" onClick={() => confirm("Delete this opening?") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button disabled={save.isPending} className={primaryButton}>Save</button>
      </Actions>
    </form>
  );
}

type CandidateDraft = Omit<Candidate, "id" | "createdAt" | "updatedAt">;
const blankCandidate = (openingId: number | null): CandidateDraft => ({
  openingId,
  name: "",
  email: "",
  phone: "",
  source: "LinkedIn",
  stage: "Applied",
  rating: 0,
  resumeUrl: "",
  linkedinUrl: "",
  expectedSalaryInr: 0,
  noticeDays: 0,
  nextStep: "",
  nextStepDate: "",
  rejectReason: "",
  notes: "",
});

export function CandidateForm({ candidate, defaultOpening, onClose }: { candidate: Candidate | null; defaultOpening: number | null; onClose: () => void }) {
  const { data: openings = [] } = useOpenings();
  const [draft, setDraft] = useState<CandidateDraft>(candidate ?? blankCandidate(defaultOpening));
  const set = <K extends keyof CandidateDraft>(key: K, value: CandidateDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => (candidate ? osFetch("PATCH", `/api/os/candidates/${candidate.id}`, draft) : osFetch("POST", "/api/os/candidates", draft)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/candidates/${candidate?.id}`));
  const hire = useOsMutation(() => osFetch("POST", `/api/os/candidates/${candidate?.id}/hire`, { monthlyPayInr: draft.expectedSalaryInr }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input required value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Opening">
          <select value={draft.openingId ?? ""} onChange={(e) => set("openingId", e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">General / talent pool</option>
            {openings.map((opening) => <option key={opening.id} value={opening.id}>{opening.title}</option>)}
          </select>
        </Field>
        <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
        <Field label="Phone"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
        <Field label="Stage">
          <select value={draft.stage} onChange={(e) => set("stage", e.target.value as CandidateDraft["stage"])} className={inputClass}>{CANDIDATE_STAGES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Source">
          <select value={draft.source} onChange={(e) => set("source", e.target.value as CandidateDraft["source"])} className={inputClass}>{CANDIDATE_SOURCES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Rating">
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button key={star} type="button" aria-label={`${star} star${star > 1 ? "s" : ""}`} onClick={() => set("rating", draft.rating === star ? 0 : star)} className={`text-xl ${star <= draft.rating ? "text-amber-300" : "text-white/20"}`}>★</button>
            ))}
          </div>
        </Field>
        <Field label="Expected pay (₹ / month)"><input type="number" min={0} value={draft.expectedSalaryInr || ""} onChange={(e) => set("expectedSalaryInr", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Resume link"><input value={draft.resumeUrl} onChange={(e) => set("resumeUrl", e.target.value)} className={inputClass} placeholder="https://drive.google.com/…" /></Field>
        <Field label="LinkedIn"><input value={draft.linkedinUrl} onChange={(e) => set("linkedinUrl", e.target.value)} className={inputClass} placeholder="https://linkedin.com/in/…" /></Field>
        <Field label="Next step"><input value={draft.nextStep} onChange={(e) => set("nextStep", e.target.value)} className={inputClass} placeholder="Technical round with Aryan" /></Field>
        <Field label="Next step date"><input type="date" value={draft.nextStepDate} onChange={(e) => set("nextStepDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Notice period (days)"><input type="number" min={0} value={draft.noticeDays || ""} onChange={(e) => set("noticeDays", Number(e.target.value))} className={inputClass} /></Field>
        {draft.stage === "Rejected" && <Field label="Why not"><input value={draft.rejectReason} onChange={(e) => set("rejectReason", e.target.value)} className={inputClass} /></Field>}
      </div>
      <Field label="Interview notes"><textarea rows={4} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error || hire.error} />
      <Actions>
        {candidate && <button type="button" onClick={() => confirm("Delete this candidate?") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        {candidate && candidate.stage !== "Hired" && (
          <button type="button" onClick={() => confirm(`Hire ${candidate.name}? They'll be added to People with an onboarding checklist.`) && hire.mutate(undefined, { onSuccess: onClose })} className={ghostButton}>
            Hire → People
          </button>
        )}
        <button disabled={save.isPending} className={primaryButton}>Save</button>
      </Actions>
    </form>
  );
}
