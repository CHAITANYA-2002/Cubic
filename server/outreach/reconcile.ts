import { planReconcile, sequenceByKey, type ReconcileSnapshot, type SequenceDef, type SequenceEntity } from "../../shared/outreach";
import type { D1Database } from "../db/d1";
import { entityInfo } from "./entities";
import { startStatements, stopStatements } from "./sequences";

// Lazy daily runner (Pages has no cron). Called from GET /api/os/tasks and the outreach alert
// provider; the app_docs key "sequences-run" holds the IST date it last ran, so it runs once a day.

const CLAIM_KEY = "sequences-run";

/** True for exactly one caller per day: the upsert only changes the row when the date differs. */
async function claimDay(db: D1Database, day: string): Promise<boolean> {
  const data = JSON.stringify(day);
  const result = await db
    .prepare("INSERT INTO app_docs (key, data, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET data = ?2, updated_at = ?3 WHERE app_docs.data <> ?2")
    .bind(CLAIM_KEY, data, new Date().toISOString())
    .run();
  return result.meta.changes > 0;
}

type Row = Record<string, unknown>;
const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));
const num = (value: unknown) => Number(value ?? 0);
const rows = async (db: D1Database, sql: string) => (await db.prepare(sql).all<Row>()).results ?? [];

async function loadSnapshot(db: D1Database): Promise<ReconcileSnapshot> {
  const [runs, projects, clients, deals, leads] = await Promise.all([
    rows(db, "SELECT r.id, r.sequence_key, r.entity, r.entity_id, r.started_at, r.stopped_at, (SELECT COUNT(*) FROM tasks t WHERE t.sequence_run_id = r.id AND t.done = 0) AS open_tasks FROM sequence_runs r"),
    rows(db, "SELECT id, client_id, status, delivered_at FROM projects"),
    rows(db, "SELECT c.id, c.stage, c.outreach_status, c.created_at, v.last_touch_at FROM clients c LEFT JOIN v_account_last_touch v ON v.client_id = c.id"),
    rows(db, "SELECT id, client_id, stage FROM deals"),
    rows(db, "SELECT id, status FROM leads WHERE id IN (SELECT entity_id FROM sequence_runs WHERE entity = 'lead' AND stopped_at = '')"),
  ]);
  return {
    runs: runs.map((r) => ({ id: num(r.id), sequenceKey: str(r.sequence_key), entity: str(r.entity) as SequenceEntity, entityId: num(r.entity_id), startedAt: str(r.started_at), stoppedAt: str(r.stopped_at), openTasks: num(r.open_tasks) })),
    projects: projects.map((p) => ({ id: num(p.id), clientId: num(p.client_id), status: str(p.status), deliveredAt: str(p.delivered_at) })),
    clients: clients.map((c) => ({ id: num(c.id), stage: str(c.stage), outreachStatus: str(c.outreach_status), lastTouchAt: str(c.last_touch_at), createdAt: str(c.created_at) })),
    deals: deals.map((d) => ({ id: num(d.id), clientId: d.client_id === null || d.client_id === undefined ? null : num(d.client_id), stage: str(d.stage) })),
    leads: leads.map((l) => ({ id: num(l.id), status: str(l.status) })),
  };
}

/**
 * Starts after-delivery and reactivation runs and stops cold, lead, finished and orphaned runs.
 * Returns null when another call already ran today. Each start is its own batch so one conflict
 * (a run started by hand a moment ago) cannot block the rest.
 */
export async function reconcileSequences(db: D1Database, today: string): Promise<{ started: number; stopped: number } | null> {
  if (!(await claimDay(db, today))) return null;
  const snapshot = await loadSnapshot(db);
  const plan = planReconcile(snapshot, today);
  const byId = new Map(snapshot.runs.map((run) => [run.id, run]));
  const stops = plan.stop.flatMap((item) => {
    const run = byId.get(item.runId);
    return run ? stopStatements(db, run, item.reason, null) : [];
  });
  if (stops.length > 0) await db.batch(stops);

  let started = 0;
  for (const start of plan.start) {
    const info = await entityInfo(db, start.entity, start.entityId);
    if (!info) continue;
    const def = sequenceByKey(start.key) as SequenceDef;
    try {
      await db.batch(startStatements(db, info, def, start.anchor, { user: null, assignee: info.owner, notBefore: today }));
      started += 1;
    } catch (error) {
      console.error("Sequence start skipped", start.key, start.entity, start.entityId, error instanceof Error ? error.message : error);
    }
  }
  return { started, stopped: plan.stop.length };
}

/** For callers that must never fail because of the runner (tasks list, alert feed). */
export async function reconcileQuietly(db: D1Database, today: string): Promise<void> {
  try {
    await reconcileSequences(db, today);
  } catch (error) {
    console.error("Sequence reconcile failed", error instanceof Error ? error.message : error);
  }
}
