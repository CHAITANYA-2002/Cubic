import { Hono } from "hono";
import type { AppEnv } from "../env";
import { tasks } from "../db/tables";
import { scopeWhere } from "../crm/access";
import { projectParam } from "./common";

/** Tasks linked to a project. Created and edited through the shared /api/os/tasks endpoints. */
export const projectTaskRoutes = new Hono<AppEnv>();

projectTaskRoutes.get("/api/os/projects/:id/tasks", async (c) => {
  const project = await projectParam(c);
  const scope = scopeWhere(c.get("user"));
  const where = ["entity = 'project'", "entity_id = ?", scope.where].filter(Boolean).join(" AND ");
  const rows = await tasks.all(c.env.DB, where, [project.id, ...scope.params]);
  // Open first (soonest due first, undated last), then finished ones.
  const open = rows.filter((task) => !task.done).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  return c.json([...open, ...rows.filter((task) => task.done)]);
});
