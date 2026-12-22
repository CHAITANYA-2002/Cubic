import { useState, type FormEvent } from "react";
import type { ChangeRequest, ChangeStatus } from "@shared/delivery";
import type { Project } from "@shared/os";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useChanges } from "@/lib/delivery-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { MilestoneInvoiceButton } from "../billing/MilestoneInvoiceButton";
import { Badge, Empty, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { chipButton, money, useHasMoney } from "./common";

const tone: Record<ChangeStatus, "default" | "info" | "good" | "bad"> = { Draft: "default", Sent: "info", Approved: "good", Rejected: "bad", Withdrawn: "default" };
type Draft = { title: string; description: string; extraDays: number; amount: number };
const blank: Draft = { title: "", description: "", extraDays: 0, amount: 0 };

function ChangeFields({ draft, onChange, hasMoney, currency }: { draft: Draft; onChange: (next: Draft) => void; hasMoney: boolean; currency: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="What changes"><input required value={draft.title} onChange={(e) => onChange({ ...draft, title: e.target.value })} className={inputClass} placeholder="Add a blog section" /></Field>
      <Field label="Extra days"><input type="number" min={0} value={draft.extraDays} onChange={(e) => onChange({ ...draft, extraDays: Number(e.target.value) })} className={inputClass} /></Field>
      {hasMoney && <Field label={`Price (${currency})`}><input type="number" min={0} value={draft.amount} onChange={(e) => onChange({ ...draft, amount: Number(e.target.value) })} className={inputClass} /></Field>}
      <div className="sm:col-span-2">
        <Field label="Details the client will read"><textarea rows={3} value={draft.description} onChange={(e) => onChange({ ...draft, description: e.target.value })} className={inputClass} /></Field>
      </div>
    </div>
  );
}

function RecordDecision({ change, onDone }: { change: ChangeRequest; onDone: () => void }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const decide = useOsMutation((status: "Approved" | "Rejected") => osFetch("PATCH", `/api/os/change-requests/${change.id}`, { status, decidedByName: name, note }));
  return (
    <div className="space-y-2 rounded-xl border border-white/10 p-3">
      <p className="text-xs t-muted">Record a decision the client sent by email or WhatsApp. Keep their message.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Decided by (name)" aria-label="Decided by" />
        <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="e.g. Email of 12 Jan" aria-label="Note" />
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={name.trim().length < 2 || decide.isPending} onClick={() => decide.mutate("Approved", { onSuccess: onDone })} className={primaryButton}>Record approval</button>
        <button type="button" disabled={name.trim().length < 2 || decide.isPending} onClick={() => decide.mutate("Rejected", { onSuccess: onDone })} className={ghostButton}>Record rejection</button>
      </div>
      <FormError error={decide.error} />
    </div>
  );
}

function ChangeCard({ change, project }: { change: ChangeRequest; project: Project }) {
  const me = useMe();
  const hasMoney = useHasMoney();
  const [draft, setDraft] = useState<Draft>({ title: change.title, description: change.description, extraDays: change.extraDays, amount: change.amount });
  const [recording, setRecording] = useState(false);
  const update = useOsMutation((body: Record<string, unknown>) => osFetch("PATCH", `/api/os/change-requests/${change.id}`, body));
  const milestone = project.milestones.find((m) => m.id === change.milestoneId);
  const open = change.status === "Draft" || change.status === "Sent";

  return (
    <li className="space-y-3 rounded-xl border border-white/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium t-primary">{change.title}</p>
        <span className="flex items-center gap-2 text-xs t-muted">
          +{change.extraDays} days{hasMoney && ` · ${money(change.amount, change.currency)}`}
          <Badge tone={tone[change.status]}>{change.status}</Badge>
        </span>
      </div>
      {change.status === "Draft" ? <ChangeFields draft={draft} onChange={setDraft} hasMoney={hasMoney} currency={change.currency} /> : change.description && <p className="whitespace-pre-line text-sm t-secondary">{change.description}</p>}
      {change.decidedAt && (
        <p className="text-xs t-muted">{change.status} by {change.decidedByName} on {formatDate(change.decidedAt)}{change.decisionNote && ` · "${change.decisionNote}"`}</p>
      )}
      {change.sentAt && change.status === "Sent" && <p className="text-xs t-muted">Sent {formatDate(change.sentAt)}. The client can approve or decline it in their portal.</p>}
      <div className="flex flex-wrap gap-2">
        {change.status === "Draft" && <button type="button" onClick={() => update.mutate(draft)} className={chipButton}>Save draft</button>}
        {change.status === "Draft" && <button type="button" onClick={() => update.mutate({ ...draft, status: "Sent" })} className={chipButton}>Send to client portal</button>}
        {open && isAdminRole(me.role) && !recording && <button type="button" onClick={() => setRecording(true)} className={chipButton}>Record client decision</button>}
        {open && <button type="button" onClick={() => confirm("Withdraw this change request?") && update.mutate({ status: "Withdrawn" })} className={chipButton}>Withdraw</button>}
        {change.status === "Approved" && milestone && hasMoney && <MilestoneInvoiceButton project={project} milestone={milestone} />}
      </div>
      {recording && open && <RecordDecision change={change} onDone={() => setRecording(false)} />}
      <FormError error={update.error} />
    </li>
  );
}

/** Scope changes: priced and dated in writing, approved by the client, never absorbed silently. */
export function ChangeRequests({ project }: { project: Project }) {
  const hasMoney = useHasMoney();
  const { data = [], isLoading } = useChanges(project.id);
  const [draft, setDraft] = useState<Draft>(blank);
  const create = useOsMutation((body: Draft) => osFetch("POST", `/api/os/projects/${project.id}/changes`, body));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate(draft, { onSuccess: () => setDraft(blank) });
  };
  return (
    <div className="space-y-5">
      {isLoading ? <p className="text-sm t-muted">Loading…</p> : data.length === 0 ? <Empty>No change requests. When the client asks for something outside the SOW, draft it here the same day.</Empty> : (
        <ul className="space-y-3">{data.map((change) => <ChangeCard key={`${change.id}-${change.updatedAt}`} change={change} project={project} />)}</ul>
      )}
      <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider t-muted">New change request</p>
        <ChangeFields draft={draft} onChange={setDraft} hasMoney={hasMoney} currency={project.currency} />
        <FormError error={create.error} />
        <div className="flex justify-end"><button disabled={create.isPending} className={primaryButton}>{create.isPending ? "Saving…" : "Save as draft"}</button></div>
      </form>
    </div>
  );
}
