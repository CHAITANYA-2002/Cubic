import { useState } from "react";
import { MILESTONE_STATUSES, type Milestone, type Project } from "@shared/os";
import type { MilestoneApproval } from "@shared/delivery";
import { formatDate, newLocalId, osFetch, useOsMutation } from "@/lib/os-api";
import { useApprovals } from "@/lib/delivery-api";
import { istDateTime } from "@/lib/workspace-api";
import { MilestoneInvoiceButton } from "../billing/MilestoneInvoiceButton";
import { Actions, Badge, FormError, ghostButton, inputClass, primaryButton } from "../ui";
import { chipButton, money, useHasMoney } from "./common";

function MilestoneRow({ m, hasMoney, onPatch, onRemove }: { m: Milestone; hasMoney: boolean; onPatch: (change: Partial<Milestone>) => void; onRemove: () => void }) {
  return (
    <div className={`grid gap-2 ${hasMoney ? "sm:grid-cols-[1fr_130px_120px_110px_auto]" : "sm:grid-cols-[1fr_130px_110px_auto]"}`}>
      <input value={m.title} onChange={(e) => onPatch({ title: e.target.value })} className={inputClass} placeholder="Milestone" required aria-label="Milestone title" />
      <input type="date" value={m.dueDate} onChange={(e) => onPatch({ dueDate: e.target.value })} className={inputClass} aria-label="Due date" />
      {hasMoney && <input type="number" min={0} value={m.amountInr} onChange={(e) => onPatch({ amountInr: Number(e.target.value) })} className={inputClass} aria-label="Amount" />}
      <select value={m.status} onChange={(e) => onPatch({ status: e.target.value as Milestone["status"] })} className={inputClass} aria-label="Status">
        {MILESTONE_STATUSES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <button type="button" onClick={onRemove} className="px-2 text-sm text-red-300" aria-label="Remove milestone">✕</button>
    </div>
  );
}

function RecordApproval({ project, milestone }: { project: Project; milestone: Milestone }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const record = useOsMutation(() => osFetch("POST", `/api/os/projects/${project.id}/milestones/${encodeURIComponent(milestone.id)}/approve`, { approvedByName: name, note }));
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={chipButton}>Record approval</button>;
  return (
    <div className="mt-2 grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-[1fr_1fr_auto]">
      <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Approved by (name)" aria-label="Approved by" />
      <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="e.g. Email of 12 Jan" aria-label="Note" />
      <button type="button" disabled={name.trim().length < 2 || record.isPending} onClick={() => record.mutate(undefined, { onSuccess: () => setOpen(false) })} className={primaryButton}>Save</button>
      <FormError error={record.error} />
    </div>
  );
}

function ApprovalLine({ approval }: { approval: MilestoneApproval }) {
  return <Badge tone="good">Approved by {approval.approvedByName} · {approval.via === "portal" ? "portal" : "recorded"} · {istDateTime(approval.at)}</Badge>;
}

/** Milestones: what the client sees in the portal, sign-off status, and milestone invoices. */
export function ProjectMilestones({ project }: { project: Project }) {
  const hasMoney = useHasMoney();
  const { data: approvals = [] } = useApprovals(project.id);
  const [milestones, setMilestones] = useState<Milestone[]>(project.milestones);
  const [base, setBase] = useState(project.updatedAt);
  const save = useOsMutation(() => osFetch<Project>("PATCH", `/api/os/projects/${project.id}`, { milestones, expectedUpdatedAt: base }));
  const patch = (id: string, change: Partial<Milestone>) => setMilestones(milestones.map((m) => (m.id === id ? { ...m, ...change } : m)));
  const dirty = JSON.stringify(milestones) !== JSON.stringify(project.milestones);
  const saved = new Set(project.milestones.map((m) => m.id));

  return (
    <div className="space-y-3">
      <p className="text-xs t-muted">Shown to the client in their portal. Mark a milestone Done when delivered; the client then signs it off there.</p>
      {milestones.map((m) => {
        const approval = approvals.find((a) => a.milestoneId === m.id);
        return (
          <div key={m.id} className="space-y-2 rounded-xl border border-white/10 p-3">
            <MilestoneRow m={m} hasMoney={hasMoney} onPatch={(change) => patch(m.id, change)} onRemove={() => setMilestones(milestones.filter((x) => x.id !== m.id))} />
            {saved.has(m.id) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {approval ? <ApprovalLine approval={approval} /> : <RecordApproval project={project} milestone={m} />}
                {hasMoney && m.amountInr > 0 && <span className="t-muted">{money(m.amountInr, project.currency)} · due {formatDate(m.dueDate)}</span>}
                {hasMoney && <MilestoneInvoiceButton project={project} milestone={m} />}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" onClick={() => setMilestones([...milestones, { id: newLocalId(), title: "", dueDate: "", status: "Pending", amountInr: 0 }])} className={ghostButton}>
        + Milestone
      </button>
      <FormError error={save.error} />
      <Actions>
        <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate(undefined, { onSuccess: (next) => setBase(next.updatedAt) })} className={primaryButton}>
          {save.isPending ? "Saving…" : "Save milestones"}
        </button>
      </Actions>
    </div>
  );
}
