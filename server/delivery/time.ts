import { Hono } from "hono";
import { seesEverything } from "../../shared/team";
import { timeEntryInput, type TimeEntry } from "../../shared/delivery";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { HttpError, parseId, readJson } from "../http";
import { now } from "../os/records";
import { audit } from "../security/audit";
import { all, projectParam, str, type Row } from "./common";
import { timeEntries } from "./tables";

/** Time log, for margin only: pricing is fixed-price, time is never billed by the hour. */
export const timeRoutes = new Hono<AppEnv>();

const entryFromRow = (r: Row): TimeEntry => ({ ...timeEntries.fromRow(r), userName: str(r.user_name) });

async function assertBelongs(db: D1Database, projectId: number, taskId: number | null, changeRequestId: number | null) {
  if (taskId && !(await db.prepare("SELECT 1 FROM tasks WHERE id = ? AND entity = 'project' AND entity_id = ?").bind(taskId, projectId).first())) {
    throw new HttpError(400, "That task is not linked to this project.");
  }
  if (changeRequestId && !(await db.prepare("SELECT 1 FROM change_requests WHERE id = ? AND project_id = ?").bind(changeRequestId, projectId).first())) {
    throw new HttpError(400, "That change request belongs to another project.");
  }
}

timeRoutes.get("/api/os/projects/:id/time", async (c) => {
  const project = await projectParam(c);
  const rows = await all(
    c.env.DB,
    "SELECT t.*, u.name AS user_name FROM time_entries t LEFT JOIN users u ON u.id = t.user_id WHERE t.project_id = ? ORDER BY t.date DESC, t.id DESC LIMIT 500",
    [project.id],
  );
  return c.json(rows.map(entryFromRow));
});

timeRoutes.post("/api/os/projects/:id/time", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const project = await projectParam(c);
  const input = timeEntryInput.parse(await readJson(c));
  await assertBelongs(db, project.id, input.taskId, input.changeRequestId);
  const saved = timeEntries.firstRow(await timeEntries.insert(db, { ...input, projectId: project.id, userId: user.id, createdAt: now() }).run());
  if (!saved) throw new Error("Time entry insert returned no row");
  return c.json({ ...saved, userName: user.name } satisfies TimeEntry, 201);
});

/** Your own entry, or any entry for an owner or admin. Audited, like every delete. */
timeRoutes.delete("/api/os/time/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const entry = await timeEntries.byId(db, id);
  if (!entry) throw new HttpError(404, "Time entry not found");
  if (entry.userId !== user.id && !seesEverything(user.role)) throw new HttpError(403, "You can only delete your own time entries.");
  await db.batch([timeEntries.remove(db, id), await audit(c, { action: "record.delete", entity: "time_entry", entityId: id, before: entry })]);
  return c.body(null, 204);
});
