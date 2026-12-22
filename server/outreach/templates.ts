import { Hono } from "hono";
import { templateInput } from "../../shared/outreach";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { assertAdmin } from "../crm/access";
import { audit } from "../security/audit";
import { seedTemplatesIfEmpty } from "./seeds";
import { messageTemplates } from "./tables";

/** Message templates. Everyone with the tasks area reads them (for the Send menu); admins edit. */
export const templateRoutes = new Hono<AppEnv>();

templateRoutes.get("/api/os/templates", async (c) => {
  const db = c.env.DB;
  await seedTemplatesIfEmpty(db);
  const rows = await messageTemplates.all(db);
  return c.json([...rows].sort((a, b) => a.stage.localeCompare(b.stage) || a.name.localeCompare(b.name)));
});

templateRoutes.post("/api/os/templates", async (c) => {
  const db = c.env.DB;
  assertAdmin(c.get("user"));
  const input = templateInput.parse(await readJson(c));
  const stamp = new Date().toISOString();
  return c.json(messageTemplates.firstRow(await messageTemplates.insert(db, { ...input, createdAt: stamp, updatedAt: stamp }).run()), 201);
});

templateRoutes.patch("/api/os/templates/:id", async (c) => {
  const db = c.env.DB;
  assertAdmin(c.get("user"));
  const id = parseId(c);
  const previous = await messageTemplates.byId(db, id);
  if (!previous) throw new HttpError(404, "Template not found");
  const input = templateInput.parse({ ...previous, ...(await readJson(c)) });
  return c.json(messageTemplates.firstRow(await messageTemplates.update(db, id, { ...input, updatedAt: new Date().toISOString() }).run()));
});

templateRoutes.delete("/api/os/templates/:id", async (c) => {
  const db = c.env.DB;
  assertAdmin(c.get("user"));
  const id = parseId(c);
  const previous = await messageTemplates.byId(db, id);
  if (!previous) throw new HttpError(404, "Template not found");
  await db.batch([messageTemplates.remove(db, id), await audit(c, { action: "record.delete", entity: "message_template", entityId: id, before: previous })]);
  return c.body(null, 204);
});
