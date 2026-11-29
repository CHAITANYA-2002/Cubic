import { useState, type FormEvent } from "react";
import { DEFAULT_ONBOARDING, EMPLOYMENT_TYPES, EXIT_TYPES, PERSON_STATUSES, type Person } from "@shared/company";
import { todayIso } from "@shared/os";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { useMe, usePeople, useTeam } from "@/lib/workspace-api";
import { Actions, dangerButton, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { Checklist } from "./shared";

type Draft = Omit<Person, "id" | "createdAt" | "updatedAt">;
const blank = (): Draft => ({
  name: "",
  title: "",
  department: "",
  type: "Full-time",
  status: "Onboarding",
  email: "",
  phone: "",
  location: "",
  startDate: todayIso(),
  endDate: "",
  monthlyPayInr: 0,
  managerId: null,
  userId: null,
  candidateId: null,
  onboarding: DEFAULT_ONBOARDING,
  offboarding: [],
  exitType: "",
  exitReason: "",
  notes: "",
});

/** Starts an exit: reason, last day and (owner only) switching off their Cubic OS login. */
function ExitForm({ person, onDone }: { person: Person; onDone: () => void }) {
  const me = useMe();
  const [exitType, setExitType] = useState<(typeof EXIT_TYPES)[number]>("Resigned");
  const [exitReason, setExitReason] = useState("");
  const [endDate, setEndDate] = useState(todayIso());
  const [revokeLogin, setRevokeLogin] = useState(true);
  const offboard = useOsMutation(() => osFetch("POST", `/api/os/people/${person.id}/offboard`, { exitType, exitReason, endDate, revokeLogin }));
  const canRevoke = me.role === "owner" && person.userId !== null;

  return (
    <div className="space-y-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
      <p className="text-sm font-semibold text-red-200">Start exit for {person.name}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Reason">
          <select value={exitType} onChange={(e) => setExitType(e.target.value as typeof exitType)} className={inputClass}>
            {EXIT_TYPES.filter(Boolean).map((value) => <option key={value}>{value}</option>)}
          </select>
        </Field>
        <Field label="Last working day"><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} /></Field>
      </div>
      <Field label="Notes (private)"><textarea rows={2} value={exitReason} onChange={(e) => setExitReason(e.target.value)} className={inputClass} placeholder="What happened, what was agreed" /></Field>
      {canRevoke && (
        <label className="flex items-center gap-2 text-sm t-secondary">
          <input type="checkbox" checked={revokeLogin} onChange={(e) => setRevokeLogin(e.target.checked)} className="h-4 w-4 accent-red-400" />
          Switch off their Cubic OS login now and sign them out everywhere
        </label>
      )}
      <FormError error={offboard.error} />
      <button type="button" disabled={offboard.isPending} onClick={() => offboard.mutate(undefined, { onSuccess: onDone })} className="rounded-xl bg-red-500/80 px-4 py-2 text-sm text-white hover:bg-red-500 disabled:opacity-50">
        {offboard.isPending ? "Starting…" : "Start offboarding"}
      </button>
    </div>
  );
}

export function PersonForm({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const { data: team = [] } = useTeam();
  const { data: everyone = [] } = usePeople();
  const [draft, setDraft] = useState<Draft>(person ?? blank());
  const [exiting, setExiting] = useState(false);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => (person ? osFetch("PATCH", `/api/os/people/${person.id}`, draft) : osFetch("POST", "/api/os/people", draft)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/people/${person?.id}`));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };
  const leaving = draft.status === "On notice" || draft.status === "Exited";

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input required value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Job title"><input value={draft.title} onChange={(e) => set("title", e.target.value)} className={inputClass} /></Field>
        <Field label="Department"><input value={draft.department} onChange={(e) => set("department", e.target.value)} className={inputClass} /></Field>
        <Field label="Type">
          <select value={draft.type} onChange={(e) => set("type", e.target.value as Draft["type"])} className={inputClass}>{EMPLOYMENT_TYPES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Status">
          <select value={draft.status} onChange={(e) => set("status", e.target.value as Draft["status"])} className={inputClass}>{PERSON_STATUSES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Monthly pay (₹)"><input type="number" min={0} value={draft.monthlyPayInr || ""} onChange={(e) => set("monthlyPayInr", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
        <Field label="Phone"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
        <Field label="Start date"><input type="date" value={draft.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Location"><input value={draft.location} onChange={(e) => set("location", e.target.value)} className={inputClass} /></Field>
        <Field label="Reports to">
          <select value={draft.managerId ?? ""} onChange={(e) => set("managerId", e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">—</option>
            {everyone.filter((p) => p.id !== person?.id && p.status !== "Exited").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Cubic OS login" hint="Link their workspace account, if they have one">
          <select value={draft.userId ?? ""} onChange={(e) => set("userId", e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">No login</option>
            {team.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </Field>
      </div>

      <Checklist label="Onboarding" items={draft.onboarding} onChange={(items) => set("onboarding", items)} />
      {(leaving || draft.offboarding.length > 0) && <Checklist label="Offboarding" items={draft.offboarding} onChange={(items) => set("offboarding", items)} />}
      {leaving && draft.exitType && (
        <p className="text-xs t-muted">Exit: {draft.exitType}{draft.endDate && ` · last day ${draft.endDate}`}{draft.exitReason && ` · ${draft.exitReason}`}</p>
      )}

      <Field label="Notes"><textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>

      {person && !leaving && (exiting ? <ExitForm person={person} onDone={onClose} /> : null)}

      <FormError error={save.error || remove.error} />
      <Actions>
        {person && <button type="button" onClick={() => confirm("Delete this record permanently? Use 'Start exit' to keep their history.") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        {person && !leaving && !exiting && <button type="button" onClick={() => setExiting(true)} className={ghostButton}>Start exit…</button>}
        <button disabled={save.isPending} className={primaryButton}>Save</button>
      </Actions>
    </form>
  );
}
