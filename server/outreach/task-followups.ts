import type { Task } from "../../shared/crm";
import { nextDue, sequenceByKey, stepOfTask } from "../../shared/outreach";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { tasks, type UserRow } from "../db/tables";
import { timelineEntry } from "../crm/timeline";
import { sequenceRuns } from "./tables";

/** A repeating task, when ticked off, books its next occurrence (once: an identical open copy blocks it). */
async function nextOccurrence(db: D1Database, task: Task, today: string): Promise<D1PreparedStatement[]> {
  if (!task.repeat) return [];
  const due = nextDue(task.dueDate, task.repeat, today);
  const twin = await db
    .prepare("SELECT 1 AS ok FROM tasks WHERE done = 0 AND title = ? AND due_date = ? AND entity = ? AND COALESCE(entity_id, 0) = ?")
    .bind(task.title, due, task.entity, task.entityId ?? 0)
    .first();
  if (twin) return [];
  const stamp = new Date().toISOString();
  const { id: _id, ...rest } = task;
  return [tasks.insert(db, { ...rest, dueDate: due, done: false, waitingOnClient: false, sequenceRunId: null, completedAt: "", createdAt: stamp, updatedAt: stamp })];
}

/** A finished sequence step with a logKind (the referral ask) is written to the timeline: on the account for projects. */
async function stepLog(db: D1Database, task: Task, user: UserRow): Promise<D1PreparedStatement[]> {
  if (task.sequenceRunId === null) return [];
  const run = await sequenceRuns.byId(db, task.sequenceRunId);
  const def = run ? sequenceByKey(run.sequenceKey) : undefined;
  if (!run || !def) return [];
  const { results } = await db.prepare("SELECT id FROM tasks WHERE sequence_run_id = ? ORDER BY id").bind(run.id).all<{ id: number }>();
  const ids = (results ?? []).map((row) => Number(row.id));
  const step = stepOfTask(def, task.title, ids.indexOf(task.id), ids.length);
  if (!step?.logKind) return [];
  const text = `${step.title} (${def.name})`;
  if (run.entity !== "project") return [timelineEntry(db, run.entity, run.entityId, step.logKind, text, user)];
  const project = await db.prepare("SELECT client_id FROM projects WHERE id = ?").bind(run.entityId).first<{ client_id: number }>();
  return project ? [timelineEntry(db, "client", Number(project.client_id), step.logKind, text, user)] : [];
}

/** Extra statements for the PATCH batch when a task moves from open to done. */
export async function taskFollowUps(db: D1Database, task: Task, user: UserRow, today: string): Promise<D1PreparedStatement[]> {
  const [next, log] = await Promise.all([nextOccurrence(db, task, today), stepLog(db, task, user)]);
  return [...next, ...log];
}
