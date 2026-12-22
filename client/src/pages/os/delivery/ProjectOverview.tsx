import { useState, type FormEvent } from "react";
import { BILLING_CURRENCIES } from "@shared/money";
import { PROJECT_STATUSES, todayIso, type Project, type ProjectInput } from "@shared/os";
import { formatDate, newLocalId, osFetch, useOsMutation, type OsState } from "@/lib/os-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { AssigneeSelect } from "../parts";
import { SequenceButton } from "../outreach/SequenceButton";
import { Actions, dangerButton, Empty, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { useHasMoney } from "./common";

export const blankProject = (clientId: number): ProjectInput => ({
  clientId,
  dealId: null,
  name: "",
  service: "",
  status: "Planning",
  startDate: todayIso(),
  dueDate: "",
  budgetInr: 0,
  milestones: [],
  updates: [],
  notes: "",
  leadUserId: null,
  currency: "INR",
  estimatedHours: 0,
});

type Overview = Omit<ProjectInput, "milestones">;

function UpdatesEditor({ updates, onChange }: { updates: ProjectInput["updates"]; onChange: (next: ProjectInput["updates"]) => void }) {
  const [text, setText] = useState("");
  const [visible, setVisible] = useState(true);
  const add = () => {
    if (!text.trim()) return;
    onChange([{ id: newLocalId(), date: todayIso(), text: text.trim(), visibleToClient: visible }, ...updates]);
    setText("");
  };
  return (
    <div className="space-y-2">
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} placeholder="What shipped, what's next, what is blocked, what you need from the client" />
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs t-muted">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Visible in client portal
        </label>
        <button type="button" onClick={add} className={ghostButton}>Add update</button>
      </div>
      {updates.map((u) => (
        <div key={u.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/5 p-3 text-sm">
          <div>
            <p className="text-xs t-muted">{formatDate(u.date)} {u.visibleToClient ? "· client sees this" : "· internal"}</p>
            <p className="whitespace-pre-line t-secondary">{u.text}</p>
          </div>
          <button type="button" onClick={() => onChange(updates.filter((x) => x.id !== u.id))} className="text-xs text-red-300">Remove</button>
        </div>
      ))}
    </div>
  );
}

/** Project details and client updates. Milestones have their own tab. */
export function ProjectOverview({ project, state, onSaved, onClose }: { project: Project | null; state: OsState; onSaved: (saved: Project) => void; onClose: () => void }) {
  const me = useMe();
  const hasMoney = useHasMoney();
  const { milestones: _milestones, ...initial } = project ?? blankProject(state.clients[0]?.id ?? 0);
  const [draft, setDraft] = useState<Overview>(initial);
  const [base, setBase] = useState(project?.updatedAt ?? "");
  const set = <K extends keyof Overview>(key: K, value: Overview[K]) => setDraft((prev) => ({ ...prev, [key]: value }));

  const save = useOsMutation((body: Overview) =>
    project ? osFetch<Project>("PATCH", `/api/os/projects/${project.id}`, { ...body, expectedUpdatedAt: base }) : osFetch<Project>("POST", "/api/os/projects", { ...body, milestones: [] }),
  );
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/projects/${project!.id}`));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, {
      onSuccess: (saved) => {
        setBase(saved.updatedAt);
        onSaved(saved);
      },
    });
  };

  if (state.clients.length === 0) return <Empty>Add an account first. Every project belongs to one.</Empty>;

  return (
    <form onSubmit={submit} className="space-y-4">
      {project && (
        <div className="flex justify-end">
          <SequenceButton entity="project" id={project.id} suggest="after-delivery" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project name"><input required value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Account">
          <select value={draft.clientId} onChange={(e) => set("clientId", Number(e.target.value))} className={inputClass}>
            {state.clients.map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
          </select>
        </Field>
        <Field label="Service"><input value={draft.service} onChange={(e) => set("service", e.target.value)} className={inputClass} /></Field>
        <Field label="Status" hint="Active needs a signed SOW and the deposit ticked on the Kickoff checklist, or a payment.">
          <select value={draft.status} onChange={(e) => set("status", e.target.value as Overview["status"])} className={inputClass}>
            {PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Start"><input type="date" value={draft.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Due"><input type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputClass} /></Field>
        {hasMoney && (
          <>
            <Field label="Contract value" hint="Whole units of the project currency. Approved changes add to it.">
              <input type="number" min={0} value={draft.budgetInr} onChange={(e) => set("budgetInr", Number(e.target.value))} className={inputClass} />
            </Field>
            <Field label="Currency">
              <select value={draft.currency} onChange={(e) => set("currency", e.target.value as Overview["currency"])} className={inputClass}>
                {BILLING_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
          </>
        )}
        <Field label="Estimated hours"><input type="number" min={0} step={0.5} value={draft.estimatedHours} onChange={(e) => set("estimatedHours", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Project lead"><AssigneeSelect value={draft.leadUserId} onChange={(id) => set("leadUserId", id)} label="Project lead" /></Field>
      </div>

      <Field label="Progress updates" hint="A client-visible update at least weekly keeps the project off the silent list.">
        <UpdatesEditor updates={draft.updates} onChange={(next) => set("updates", next)} />
      </Field>

      <Field label="Internal notes"><textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {project && isAdminRole(me.role) && (
          <button type="button" onClick={() => confirm("Delete this project?") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>
        )}
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : project ? "Save project" : "Create project"}</button>
      </Actions>
    </form>
  );
}
