import { useState } from "react";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { canSignOff, type PortalProjectV2 } from "@shared/delivery";
import type { Milestone } from "@shared/os";
import { formatMoney } from "@shared/money";
import { portalFetch } from "@/lib/delivery-api";
import { formatDate } from "@/lib/os-api";
import { PortalError, portalInput, portalPrimary, usePortalMutation } from "./common";

const milestoneIcon = { Done: CheckCircle2, "In progress": Loader2, Pending: Circle } as const;

function SignOff({ token, project, milestone }: { token: string; project: PortalProjectV2; milestone: Milestone }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const approve = usePortalMutation(token, () => portalFetch("POST", token, `/milestones/${project.id}/${encodeURIComponent(milestone.id)}/approve`, { name }));
  if (!open) return <button onClick={() => setOpen(true)} className="text-xs text-[var(--accent-primary)] hover:underline">Approve</button>;
  return (
    <div className="mt-2 flex w-full flex-wrap items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} className={`${portalInput} max-w-xs`} placeholder="Your full name" aria-label="Your full name" />
      <button disabled={name.trim().length < 2 || approve.isPending} onClick={() => approve.mutate(undefined)} className={portalPrimary}>Confirm sign-off</button>
      <PortalError error={approve.error} />
    </div>
  );
}

/** A project's milestones with progress and sign-off. Amounts are in the project's currency. */
export function MilestoneApprovals({ token, project }: { token: string; project: PortalProjectV2 }) {
  if (project.milestones.length === 0) return null;
  const done = project.milestones.filter((m) => m.status === "Done").length;
  const pct = Math.round((done / project.milestones.length) * 100);
  return (
    <>
      <div className="mt-5 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
          <div className="h-full bg-[var(--accent-primary)]" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs t-muted">{pct}%</span>
      </div>
      <ol className="mt-5 space-y-3">
        {project.milestones.map((m) => {
          const Icon = milestoneIcon[m.status];
          const approval = project.approvals.find((a) => a.milestoneId === m.id);
          return (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-3">
                <Icon className={`h-4 w-4 ${m.status === "Done" ? "text-emerald-400" : m.status === "In progress" ? "text-[var(--accent-primary)]" : "t-muted"}`} />
                <span className={m.status === "Done" ? "t-muted" : "t-secondary"}>{m.title}</span>
              </span>
              <span className="flex items-center gap-3 text-xs t-muted">
                {m.amountInr > 0 && formatMoney(m.amountInr, project.currency)}
                <span>{formatDate(m.dueDate)}</span>
                {approval ? <span className="text-emerald-300">Approved by {approval.approvedByName}</span> : canSignOff(m, false) && <SignOff token={token} project={project} milestone={m} />}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
