import { useState, type FormEvent } from "react";
import type { Task } from "@shared/crm";
import { todayIso, type Project } from "@shared/os";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useProjectTasks } from "@/lib/delivery-api";
import { AssigneeName } from "../parts";
import { Badge, Empty, FormError, inputClass, primaryButton } from "../ui";
import { chipButton } from "./common";

type Draft = { title: string; dueDate: string; milestoneId: string; waitingOnClient: boolean };
const blank: Draft = { title: "", dueDate: "", milestoneId: "", waitingOnClient: false };

function TaskRow({ task, project }: { task: Task; project: Project }) {
  const update = useOsMutation((body: Partial<Task>) => osFetch("PATCH", `/api/os/tasks/${task.id}`, body));
  const milestone = project.milestones.find((m) => m.id === task.milestoneId);
  const late = !task.done && task.dueDate !== "" && task.dueDate < todayIso();
  return (
    <li className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <input type="checkbox" checked={task.done} onChange={(e) => update.mutate({ done: e.target.checked })} aria-label={`Done: ${task.title}`} />
      <span className={`min-w-0 flex-1 ${task.done ? "t-muted line-through" : "t-secondary"}`}>
        {task.title}
        <span className="block text-xs t-muted">
          {milestone ? `${milestone.title} · ` : ""}<AssigneeName id={task.assignedTo} />{task.dueDate && ` · due ${formatDate(task.dueDate)}`}
        </span>
      </span>
      {late && <Badge tone="bad">Overdue</Badge>}
      {!task.done && (
        <button type="button" onClick={() => update.mutate({ waitingOnClient: !task.waitingOnClient })} className={chipButton} aria-pressed={task.waitingOnClient}>
          {task.waitingOnClient ? "Waiting on client" : "Mark waiting on client"}
        </button>
      )}
      <FormError error={update.error} />
    </li>
  );
}

/** Tasks linked to this project, optionally to a milestone. They also appear on the Tasks tab. */
export function ProjectTasks({ project }: { project: Project }) {
  const { data = [], isLoading } = useProjectTasks(project.id);
  const [draft, setDraft] = useState<Draft>(blank);
  const create = useOsMutation((body: Draft) => osFetch("POST", "/api/os/tasks", { ...body, entity: "project", entityId: project.id, entityLabel: project.name }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate(draft, { onSuccess: () => setDraft(blank) });
  };
  const waiting = data.filter((task) => !task.done && task.waitingOnClient).length;
  return (
    <div className="space-y-4">
      {waiting > 0 && <p className="text-xs text-amber-200">{waiting} task{waiting === 1 ? "" : "s"} waiting on the client.</p>}
      <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_140px_160px_auto]">
        <input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputClass} placeholder="Next task" aria-label="Task" />
        <input type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} className={inputClass} aria-label="Due" />
        <select value={draft.milestoneId} onChange={(e) => setDraft({ ...draft, milestoneId: e.target.value })} className={inputClass} aria-label="Milestone">
          <option value="">No milestone</option>
          {project.milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
        </select>
        <button disabled={create.isPending} className={primaryButton}>Add</button>
        <label className="flex items-center gap-2 text-xs t-muted sm:col-span-4">
          <input type="checkbox" checked={draft.waitingOnClient} onChange={(e) => setDraft({ ...draft, waitingOnClient: e.target.checked })} /> Waiting on the client
        </label>
      </form>
      <FormError error={create.error} />
      {isLoading ? <p className="text-sm t-muted">Loading…</p> : data.length === 0 ? <Empty>No tasks linked to this project yet.</Empty> : (
        <ul className="divide-y divide-white/5">{data.map((task) => <TaskRow key={task.id} task={task} project={project} />)}</ul>
      )}
    </div>
  );
}
