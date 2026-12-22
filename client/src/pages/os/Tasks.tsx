import { useMemo, useState, type FormEvent } from "react";
import { TASK_PRIORITIES, TASK_REPEATS, type Task } from "@shared/crm";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useSequenceRuns } from "@/lib/outreach-api";
import { useCloseRecord, useRecordId } from "@/lib/record-link";
import { isAdminRole, nameOf, useMe, useTasks, useTeam } from "@/lib/workspace-api";
import { AssigneeSelect } from "./parts";
import { Actions, Badge, Empty, Field, FormError, inputClass, Modal, Panel, primaryButton, Stat } from "./ui";

const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const priorityTone = { High: "bad", Normal: "default", Low: "info" } as const;
const REPEAT_LABEL: Record<(typeof TASK_REPEATS)[number], string> = { "": "Does not repeat", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly" };
const FILTERS = { all: "All tasks", waiting: "Waiting on client", sequence: "Sequence steps", repeat: "Repeating" } as const;
type Filter = keyof typeof FILTERS;
type Repeat = (typeof TASK_REPEATS)[number];

const matches = (task: Task, filter: Filter) =>
  filter === "all" || (filter === "waiting" && task.waitingOnClient) || (filter === "sequence" && task.sequenceRunId !== null) || (filter === "repeat" && task.repeat !== "");

function RepeatSelect({ value, onChange }: { value: Repeat; onChange: (value: Repeat) => void }) {
  return (
    <select aria-label="Repeat" value={value} onChange={(e) => onChange(e.target.value as Repeat)} className={inputClass}>
      {TASK_REPEATS.map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
    </select>
  );
}

function QuickAdd() {
  const me = useMe();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(today());
  const [priority, setPriority] = useState<(typeof TASK_PRIORITIES)[number]>("Normal");
  const [repeat, setRepeat] = useState<Repeat>("");
  const [assignedTo, setAssignedTo] = useState<number | null>(me.id);
  const add = useOsMutation(() => osFetch("POST", "/api/os/tasks", { title, dueDate, priority, repeat, assignedTo }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate(undefined, { onSuccess: () => setTitle("") });
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <Field label="New task"><input required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputClass} min-w-[260px]`} placeholder="Send proposal to Acme" /></Field>
      <Field label="Due"><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} /></Field>
      <Field label="Priority">
        <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className={inputClass}>{TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
      </Field>
      <Field label="Repeat"><RepeatSelect value={repeat} onChange={setRepeat} /></Field>
      <Field label="For"><AssigneeSelect value={assignedTo} onChange={setAssignedTo} /></Field>
      <button disabled={add.isPending} className={primaryButton}>Add</button>
      <FormError error={add.error} />
    </form>
  );
}

type EditDraft = Pick<Task, "title" | "dueDate" | "priority" | "repeat" | "waitingOnClient" | "notes" | "assignedTo">;

function TaskEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const [draft, setDraft] = useState<EditDraft>({ title: task.title, dueDate: task.dueDate, priority: task.priority, repeat: task.repeat, waitingOnClient: task.waitingOnClient, notes: task.notes, assignedTo: task.assignedTo });
  const set = <K extends keyof EditDraft>(key: K, value: EditDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => osFetch("PATCH", `/api/os/tasks/${task.id}`, draft));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Task"><input required minLength={2} value={draft.title} onChange={(e) => set("title", e.target.value)} className={inputClass} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Due"><input type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Priority">
          <select value={draft.priority} onChange={(e) => set("priority", e.target.value as EditDraft["priority"])} className={inputClass}>{TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
        <Field label="Repeat" hint="Ticking it off books the next one."><RepeatSelect value={draft.repeat} onChange={(value) => set("repeat", value)} /></Field>
        <Field label="Assigned to"><AssigneeSelect value={draft.assignedTo} onChange={(id) => set("assignedTo", id)} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm t-secondary">
        <input type="checkbox" checked={draft.waitingOnClient} onChange={(e) => set("waitingOnClient", e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" /> Waiting on the client
      </label>
      <Field label="Notes"><textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      {task.entityLabel && <p className="text-xs t-muted">For: {task.entityLabel}</p>}
      <FormError error={save.error} />
      <Actions><button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save task"}</button></Actions>
    </form>
  );
}

function TaskRow({ task, sequenceName, onOpen }: { task: Task; sequenceName: string; onOpen: () => void }) {
  const { data: team } = useTeam();
  const toggle = useOsMutation(() => osFetch("PATCH", `/api/os/tasks/${task.id}`, { done: !task.done }));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/tasks/${task.id}`));
  const overdue = !task.done && task.dueDate !== "" && task.dueDate < today();
  return (
    <li className="flex items-start gap-3 py-3">
      <input type="checkbox" checked={task.done} onChange={() => toggle.mutate(undefined)} className="mt-1 h-4 w-4 accent-[var(--accent-primary)]" aria-label={`Mark "${task.title}" ${task.done ? "not done" : "done"}`} />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} className={`text-left text-sm hover:underline ${task.done ? "line-through t-muted" : "t-primary"}`}>{task.title}</button>
        <p className="mt-0.5 text-xs t-muted">
          {task.entityLabel && `${task.entityLabel} · `}{nameOf(team, task.assignedTo)}
          {task.done && task.completedAt && ` · done ${formatDate(task.completedAt)}`}
        </p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {task.sequenceRunId !== null && <Badge tone="info">{sequenceName || "Sequence"}</Badge>}
          {task.repeat && <Badge>↻ {REPEAT_LABEL[task.repeat]}</Badge>}
          {task.waitingOnClient && <Badge tone="warn">Waiting on client</Badge>}
        </div>
        <FormError error={toggle.error || remove.error} />
      </div>
      {task.priority !== "Normal" && <Badge tone={priorityTone[task.priority]}>{task.priority}</Badge>}
      {task.dueDate && <Badge tone={overdue ? "bad" : task.dueDate === today() ? "warn" : "default"}>{formatDate(task.dueDate)}</Badge>}
      <button onClick={() => confirm("Delete this task?") && remove.mutate(undefined)} className="text-xs text-red-300/70 hover:text-red-300" aria-label={`Delete "${task.title}"`}>✕</button>
    </li>
  );
}

export default function TasksView() {
  const me = useMe();
  const { data: tasks = [], isLoading } = useTasks();
  const { data: runs = [] } = useSequenceRuns();
  const recordId = useRecordId();
  const closeRecord = useCloseRecord("tasks");
  const [scope, setScope] = useState("mine");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const runName = useMemo(() => new Map(runs.map((run) => [run.id, run.name])), [runs]);
  const shown = useMemo(
    () => tasks.filter((task) => (scope === "all" || task.assignedTo === me.id || task.id === recordId) && matches(task, filter)),
    [tasks, scope, filter, me.id, recordId],
  );
  const open = shown.filter((task) => !task.done);
  const overdue = open.filter((task) => task.dueDate && task.dueDate < today());
  const dueToday = open.filter((task) => task.dueDate === today());
  const later = open.filter((task) => !task.dueDate || task.dueDate > today());
  const done = shown.filter((task) => task.done).slice(0, 20);
  const editing = tasks.find((task) => task.id === (openId ?? recordId)) ?? null;
  const closeEditor = () => {
    setOpenId(null);
    if (recordId) closeRecord();
  };

  const section = (title: string, rows: Task[], empty: string) => (
    <Panel title={`${title} (${rows.length})`}>
      {rows.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <ul className="divide-y divide-white/5">
          {rows.map((task) => <TaskRow key={task.id} task={task} sequenceName={task.sequenceRunId !== null ? runName.get(task.sequenceRunId) ?? "" : ""} onOpen={() => setOpenId(task.id)} />)}
        </ul>
      )}
    </Panel>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Follow-ups and to-dos</p>
          <h1 className="text-3xl t-primary">Tasks</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Filter tasks" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className={`${inputClass} !w-auto`}>
            {Object.entries(FILTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Whose tasks" value={scope} onChange={(e) => setScope(e.target.value)} className={`${inputClass} !w-auto`}>
            <option value="mine">My tasks</option>
            <option value="all">{isAdminRole(me.role) ? "Everyone's" : "Mine + unassigned"}</option>
          </select>
        </div>
      </header>
      <div className="grid grid-cols-3 gap-4">
        <Stat label="Overdue" value={overdue.length} tone={overdue.length ? "warn" : "default"} />
        <Stat label="Due today" value={dueToday.length} />
        <Stat label="Open" value={open.length} />
      </div>
      <Panel><QuickAdd /></Panel>
      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {section("Overdue", overdue, "Nothing overdue.")}
          {section("Today", dueToday, "Nothing due today.")}
          {section("Upcoming", later, "No upcoming tasks.")}
          {section("Recently done", done, "Finished tasks show here.")}
        </div>
      )}
      <Modal open={editing !== null} onClose={closeEditor} title="Edit task">
        {editing && <TaskEditor key={editing.id} task={editing} onClose={closeEditor} />}
      </Modal>
    </div>
  );
}
