import { Hono } from "hono";
import { overdueOwed, pauseForOverdue, silentDays, type ProjectFlags } from "../../shared/delivery";
import type { Project } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { projects } from "../db/tables";
import { all, str, today } from "./common";

/** List badges: silent N days, waiting on client, client owes overdue, pause for overdue invoices. */
export const flagRoutes = new Hono<AppEnv>();

/** Outstanding invoice due dates per client. Only dates leave this function, never amounts. */
async function overdueByClient(db: D1Database): Promise<Map<number, string[]>> {
  const rows = await all(db, "SELECT client_id, due_date FROM invoices WHERE kind = 'invoice' AND status IN ('Sent', 'Part-paid') AND due_date != ''");
  return rows.reduce((map, row) => {
    const id = Number(row.client_id);
    return new Map(map).set(id, [...(map.get(id) ?? []), str(row.due_date)]);
  }, new Map<number, string[]>());
}

export async function projectFlags(db: D1Database, day = today(), list?: Project[]): Promise<ProjectFlags[]> {
  const [rows, waiting, dueDates] = await Promise.all([
    list ? Promise.resolve(list) : projects.all(db),
    all(db, "SELECT DISTINCT entity_id FROM tasks WHERE entity = 'project' AND done = 0 AND waiting_on_client = 1"),
    overdueByClient(db),
  ]);
  const waitingIds = new Set(waiting.map((row) => Number(row.entity_id)));
  return rows.map((project) => ({
    projectId: project.id,
    silentDays: silentDays(project, day),
    waitingOnClient: waitingIds.has(project.id),
    clientOwesOverdue: project.status !== "Delivered" && overdueOwed(project.checklists, day).length > 0,
    pauseForOverdue: project.status !== "Delivered" && pauseForOverdue(dueDates.get(project.clientId) ?? [], day),
  }));
}

flagRoutes.get("/api/os/projects/flags", async (c) => c.json(await projectFlags(c.env.DB)));
