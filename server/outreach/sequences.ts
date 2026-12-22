import { Hono } from "hono";
import type { Task } from "../../shared/crm";
import {
  SEQUENCES,
  SEQUENCE_ENTITIES,
  istToday,
  sequenceByKey,
  sequenceStartInput,
  sequenceStopInput,
  sequenceTasks,
  type SequenceDef,
  type SequenceEntity,
  type SequenceRun,
  type SequenceRunView,
} from "../../shared/outreach";
import { can, seesEverything } from "../../shared/team";
import type { AppEnv } from "../env";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { raw } from "../db/sql";
import { tasks, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { assertMayTouch } from "../crm/access";
import { timelineEntry } from "../crm/timeline";
import { ENTITY_AREA, entityInfo, requireEntity, type EntityInfo } from "./entities";
import { sequenceRuns } from "./tables";

type StartOptions = { user: UserRow | null; assignee: number | null; notBefore?: string };

/** The run plus its dated tasks and a timeline note, for one batch. The live unique index stops doubles. */
export function startStatements(db: D1Database, info: EntityInfo, def: SequenceDef, anchor: string, options: StartOptions): D1PreparedStatement[] {
  const stamp = new Date().toISOString();
  const runId = raw("SELECT id FROM sequence_runs WHERE sequence_key = ? AND entity = ? AND entity_id = ? AND stopped_at = ''", [def.key, info.entity, info.id]);
  const run: Omit<SequenceRun, "id"> = {
    sequenceKey: def.key,
    entity: info.entity,
    entityId: info.id,
    anchorDate: anchor,
    startedAt: stamp,
    stoppedAt: "",
    stopReason: "",
    startedBy: options.user?.id ?? null,
  };
  const steps = sequenceTasks(def, anchor, options.notBefore);
  const taskRows = steps.map((step) => {
    const template = def.steps[step.step]?.templateKey;
    const row: Omit<Task, "id" | "sequenceRunId"> = {
      title: step.title,
      dueDate: step.dueDate,
      priority: step.priority,
      done: false,
      entity: info.entity,
      entityId: info.id,
      entityLabel: info.label,
      assignedTo: options.assignee,
      notes: `${def.name} · step ${step.step + 1} of ${def.steps.length}${template ? ` · template: ${template}` : ""}`,
      milestoneId: "",
      waitingOnClient: false,
      repeat: "",
      createdBy: options.user?.id ?? null,
      completedAt: "",
      createdAt: stamp,
      updatedAt: stamp,
    };
    return tasks.insert(db, { ...row, sequenceRunId: runId });
  });
  return [sequenceRuns.insert(db, run), ...taskRows, timelineEntry(db, info.entity, info.id, "system", `Sequence started: ${def.name}`, options.user)];
}

/** Stops a live run and deletes its unfinished tasks; finished tasks stay as history. */
export function stopStatements(db: D1Database, run: Pick<SequenceRun, "id" | "sequenceKey" | "entity" | "entityId">, reason: string, user: UserRow | null): D1PreparedStatement[] {
  const name = sequenceByKey(run.sequenceKey)?.name ?? run.sequenceKey;
  return [
    db.prepare("UPDATE sequence_runs SET stopped_at = ?, stop_reason = ? WHERE id = ? AND stopped_at = ''").bind(new Date().toISOString(), reason.slice(0, 200), run.id),
    db.prepare("DELETE FROM tasks WHERE sequence_run_id = ? AND done = 0").bind(run.id),
    timelineEntry(db, run.entity, run.entityId, "system", `Sequence stopped: ${name} (${reason})`, user),
  ];
}

/** Stops every live run of `key` on one record (e.g. the cold run when a target replies). */
export async function stopLiveRuns(db: D1Database, key: string, entity: SequenceEntity, entityId: number, reason: string, user: UserRow | null): Promise<D1PreparedStatement[]> {
  const live = await sequenceRuns.all(db, "sequence_key = ? AND entity = ? AND entity_id = ? AND stopped_at = ''", [key, entity, entityId]);
  return live.flatMap((run) => stopStatements(db, run, reason, user));
}

const RUN_VIEW_SQL = `SELECT r.*,
  (SELECT COUNT(*) FROM tasks t WHERE t.sequence_run_id = r.id AND t.done = 0) AS open_tasks,
  (SELECT COUNT(*) FROM tasks t WHERE t.sequence_run_id = r.id AND t.done = 1) AS done_tasks,
  (SELECT t.due_date FROM tasks t WHERE t.sequence_run_id = r.id AND t.done = 0 ORDER BY t.due_date, t.id LIMIT 1) AS next_due,
  (SELECT t.title FROM tasks t WHERE t.sequence_run_id = r.id AND t.done = 0 ORDER BY t.due_date, t.id LIMIT 1) AS next_title,
  (SELECT t.entity_label FROM tasks t WHERE t.sequence_run_id = r.id ORDER BY t.id LIMIT 1) AS label
FROM sequence_runs r`;

/** Runs with progress, newest first. `where` uses the alias r. */
export async function listRuns(db: D1Database, where = "", params: unknown[] = [], limit = 200): Promise<SequenceRunView[]> {
  const sql = `${RUN_VIEW_SQL}${where ? ` WHERE ${where}` : ""} ORDER BY r.id DESC LIMIT ${limit}`;
  const { results } = await db.prepare(sql).bind(...params).all<Record<string, unknown>>();
  return (results ?? []).map((row) => {
    const run = sequenceRuns.fromRow(row);
    return {
      ...run,
      name: sequenceByKey(run.sequenceKey)?.name ?? run.sequenceKey,
      label: String(row.label ?? "") || `${run.entity} #${run.entityId}`,
      openTasks: Number(row.open_tasks ?? 0),
      doneTasks: Number(row.done_tasks ?? 0),
      nextDue: String(row.next_due ?? ""),
      nextTitle: String(row.next_title ?? ""),
    };
  });
}

/** The table that owns each scoped run entity; project runs stay visible to every role that opens projects. */
const OWNER_TABLE: Partial<Record<SequenceEntity, string>> = { lead: "leads", deal: "deals", client: "clients" };

/** Sales and delivery see runs on records assigned to them or unassigned, as start/stop already enforce. */
function ownerScope(user: UserRow): { clauses: string[]; params: unknown[] } {
  if (seesEverything(user.role)) return { clauses: [], params: [] };
  const owned = Object.entries(OWNER_TABLE).map(
    ([entity, table]) => `(r.entity = '${entity}' AND EXISTS (SELECT 1 FROM ${table} o WHERE o.id = r.entity_id AND (o.assigned_to IS NULL OR o.assigned_to = ?)))`,
  );
  return { clauses: [`(r.entity = 'project' OR ${owned.join(" OR ")})`], params: owned.map(() => user.id) };
}

export const sequenceRoutes = new Hono<AppEnv>();

sequenceRoutes.get("/api/os/sequences", (c) => c.json(SEQUENCES));

sequenceRoutes.get("/api/os/sequences/runs", async (c) => {
  const user = c.get("user");
  const entity = c.req.query("entity") ?? "";
  const entityId = Number(c.req.query("entityId") ?? "");
  const allowed = SEQUENCE_ENTITIES.filter((e) => can(user.role, ENTITY_AREA[e]));
  const wanted = entity ? allowed.filter((e) => e === entity) : allowed;
  if (wanted.length === 0) return c.json([]);
  const clauses = [`r.entity IN (${wanted.map(() => "?").join(", ")})`];
  const params: unknown[] = [...wanted];
  if (Number.isInteger(entityId) && entityId > 0) {
    clauses.push("r.entity_id = ?");
    params.push(entityId);
  }
  if (c.req.query("live") === "1") clauses.push("r.stopped_at = ''");
  const scope = ownerScope(user);
  return c.json(await listRuns(c.env.DB, [...clauses, ...scope.clauses].join(" AND "), [...params, ...scope.params]));
});

sequenceRoutes.post("/api/os/sequences/start", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const input = sequenceStartInput.parse(await readJson(c));
  const def = sequenceByKey(input.key) as SequenceDef;
  if (!def.entities.includes(input.entity)) throw new HttpError(400, `${def.name} does not run on a ${input.entity}.`);
  const info = await requireEntity(db, user, input.entity, input.entityId);
  const live = await db.prepare("SELECT 1 AS ok FROM sequence_runs WHERE sequence_key = ? AND entity = ? AND entity_id = ? AND stopped_at = ''").bind(def.key, info.entity, info.id).first();
  if (live) throw new HttpError(409, `${def.name} is already running for this record.`);
  await db.batch(startStatements(db, info, def, input.anchorDate || istToday(), { user, assignee: info.owner ?? user.id }));
  const [run] = await listRuns(db, "r.sequence_key = ? AND r.entity = ? AND r.entity_id = ? AND r.stopped_at = ''", [def.key, info.entity, info.id], 1);
  return c.json(run, 201);
});

sequenceRoutes.post("/api/os/sequences/runs/:id/stop", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const run = await sequenceRuns.byId(db, parseId(c));
  if (!run) throw new HttpError(404, "Sequence run not found");
  if (run.stoppedAt) throw new HttpError(409, "This sequence has already stopped.");
  if (!can(user.role, ENTITY_AREA[run.entity])) throw new HttpError(403, "Your role cannot open this section.");
  const info = await entityInfo(db, run.entity, run.entityId);
  if (info && run.entity !== "project") assertMayTouch(user, info.owner);
  const { reason } = sequenceStopInput.parse(await readJson(c).catch(() => ({})));
  await db.batch(stopStatements(db, run, reason, user));
  const [view] = await listRuns(db, "r.id = ?", [run.id], 1);
  return c.json(view);
});
