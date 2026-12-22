import { useState } from "react";
import type { ProjectFlags } from "@shared/delivery";
import type { Project } from "@shared/os";
import { formatDate, useOsState } from "@/lib/os-api";
import { useProjectFlags } from "@/lib/delivery-api";
import { useCloseRecord, useRecordId } from "@/lib/record-link";
import { useLocation } from "wouter";
import { money, useHasMoney } from "./delivery/common";
import { ProjectOverview } from "./delivery/ProjectOverview";
import { ProjectTabs } from "./delivery/ProjectTabs";
import { Badge, Empty, ghostButton, Modal, Panel, primaryButton } from "./ui";

const statusTone = { Planning: "default", Active: "info", Review: "warn", Delivered: "good", "On hold": "bad" } as const;

/** List badges. No amounts: delivery roles see these too. */
function FlagBadges({ flags }: { flags?: ProjectFlags }) {
  if (!flags) return null;
  return (
    <>
      {flags.silentDays !== null && flags.silentDays >= 7 && <Badge tone="warn">Silent {flags.silentDays} days</Badge>}
      {flags.waitingOnClient && <Badge tone="info">Waiting on client</Badge>}
      {flags.clientOwesOverdue && <Badge tone="warn">Client owes overdue</Badge>}
      {flags.pauseForOverdue && <Badge tone="bad">Pause: client 15+ days overdue</Badge>}
    </>
  );
}

function ProjectCard({ project, clientName, flags, onOpen }: { project: Project; clientName: string; flags?: ProjectFlags; onOpen: () => void }) {
  const hasMoney = useHasMoney();
  const done = project.milestones.filter((m) => m.status === "Done").length;
  const pct = project.milestones.length ? Math.round((done / project.milestones.length) * 100) : 0;
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold t-primary">{project.name}</p>
            <Badge tone={statusTone[project.status]}>{project.status}</Badge>
            <FlagBadges flags={flags} />
          </div>
          <p className="mt-1 text-xs t-muted">
            {clientName}{hasMoney && ` · ${money(project.budgetInr, project.currency)}`} · due {formatDate(project.dueDate)}
          </p>
        </div>
        <button onClick={onOpen} className={ghostButton}>Open</button>
      </div>
      {project.milestones.length > 0 && (
        <>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/5">
            <div className="h-full bg-[var(--accent-primary)]" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-3 divide-y divide-white/5">
            {project.milestones.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className={m.status === "Done" ? "t-muted line-through" : "t-secondary"}>{m.title}</span>
                <span className="text-xs t-muted">{formatDate(m.dueDate)}{hasMoney && m.amountInr ? ` · ${money(m.amountInr, project.currency)}` : ""}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

export default function ProjectsView() {
  const { data, isLoading } = useOsState();
  const { data: flags = [] } = useProjectFlags();
  const recordId = useRecordId();
  const closeRecord = useCloseRecord("projects");
  const [, navigate] = useLocation();
  const [creating, setCreating] = useState(false);

  if (isLoading || !data) return <p className="t-muted">Loading…</p>;
  const clientName = (id: number) => {
    const client = data.clients.find((c) => c.id === id);
    return client ? client.company || client.name : "Unknown account";
  };
  const active = data.projects.filter((p) => p.status === "Active" || p.status === "Review").length;
  const open = recordId ? data.projects.find((p) => p.id === recordId) ?? null : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Delivery</p>
          <h1 className="text-3xl t-primary">Projects</h1>
        </div>
        <button onClick={() => setCreating(true)} className={primaryButton}>New project</button>
      </header>

      {active > 2 && <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200">{active} projects are active. Capacity is two: anything more is a queue, not a yes.</p>}

      {data.projects.length === 0 ? (
        <Panel><Empty>No projects yet. Mark a deal won to start one automatically.</Empty></Panel>
      ) : (
        <div className="space-y-4">
          {data.projects.map((project) => (
            <ProjectCard key={project.id} project={project} clientName={clientName(project.clientId)} flags={flags.find((f) => f.projectId === project.id)} onOpen={() => navigate(`/admin/projects/${project.id}`)} />
          ))}
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="New project" wide>
        {creating && <ProjectOverview project={null} state={data} onSaved={(saved) => { setCreating(false); navigate(`/admin/projects/${saved.id}`); }} onClose={() => setCreating(false)} />}
      </Modal>
      <Modal open={recordId !== null} onClose={closeRecord} title={open ? `${open.name} · ${clientName(open.clientId)}` : "Project"} wide>
        {recordId !== null && (open ? <ProjectTabs project={open} state={data} onClose={closeRecord} /> : <Empty>This project no longer exists or your role cannot open it.</Empty>)}
      </Modal>
    </div>
  );
}
