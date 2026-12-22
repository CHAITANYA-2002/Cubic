import { Hono } from "hono";
import { checklistPatchInput, defaultChecklists, kickoffGate, seedChecklists } from "../../shared/delivery";
import type { AppEnv } from "../env";
import { readJson } from "../http";
import { hasProjectPayment, loadProject, projectParam } from "./common";

/** Kickoff, client-owes, definition of done, handover and close lists. Guarded by "projects". */
export const checklistRoutes = new Hono<AppEnv>();

checklistRoutes.get("/api/os/projects/:id/checklists", async (c) => {
  const project = await projectParam(c);
  const hasPayment = await hasProjectPayment(c.env.DB, project);
  return c.json({ checklists: seedChecklists(project.checklists), gate: { ...kickoffGate(project.checklists, hasPayment), hasPayment } });
});

/**
 * Replaces one section. json_set writes only that key, so two people ticking different sections
 * never overwrite each other. updated_at is left alone on purpose: checklists live in their own
 * column, so a tick must not make an open project form look stale.
 */
checklistRoutes.patch("/api/os/projects/:id/checklists", async (c) => {
  const db = c.env.DB;
  const project = await projectParam(c);
  const input = checklistPatchInput.parse(await readJson(c));
  await db
    .prepare(
      `UPDATE projects SET checklists = json_set(
         CASE WHEN json_valid(checklists) AND json_type(checklists) = 'object' THEN checklists ELSE ?1 END,
         '$.' || ?2, json(?3))
       WHERE id = ?4`,
    )
    .bind(JSON.stringify(defaultChecklists()), input.section, JSON.stringify(input.items), project.id)
    .run();
  const saved = await loadProject(db, project.id);
  return c.json({ checklists: seedChecklists(saved.checklists) });
});
