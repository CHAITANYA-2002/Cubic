import { Hono } from "hono";
import { contactInput, type Contact, type ContactInput } from "../../shared/accounts";
import type { AppEnv } from "../env";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { parseId, readJson } from "../http";
import { assertClientExists, now, required } from "../os/records";
import { audit } from "../security/audit";
import { assertAdmin } from "./access";
import { contacts } from "./tables";

/** People at an account. Guarded by the clients area; deleting needs an owner or admin. */
export const contactRoutes = new Hono<AppEnv>();

/** Only one primary contact per account: setting one clears the others first. */
function clearPrimary(db: D1Database, clientId: number, input: ContactInput, keepId = 0): D1PreparedStatement[] {
  return input.isPrimary ? [db.prepare("UPDATE contacts SET is_primary = 0 WHERE client_id = ? AND id <> ?").bind(clientId, keepId)] : [];
}

contactRoutes.get("/api/os/clients/:id/contacts", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT * FROM contacts WHERE client_id = ? ORDER BY is_primary DESC, id").bind(parseId(c)).all();
  return c.json(results.map(contacts.fromRow));
});

contactRoutes.post("/api/os/clients/:id/contacts", async (c) => {
  const db = c.env.DB;
  const clientId = parseId(c);
  await assertClientExists(db, clientId);
  const input = contactInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<Contact, "id"> = { ...input, clientId, createdAt: stamp, updatedAt: stamp };
  const results = await db.batch([...clearPrimary(db, clientId, input), contacts.insert(db, row)]);
  return c.json(contacts.firstRow(results[results.length - 1]), 201);
});

contactRoutes.patch("/api/os/contacts/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = required(await contacts.byId(db, id), "Contact not found");
  const { clientId: _client, id: _id, createdAt: _created, updatedAt: _updated, ...editable } = previous;
  const input = contactInput.parse({ ...editable, ...(await readJson(c)) });
  const results = await db.batch([...clearPrimary(db, previous.clientId, input, id), contacts.update(db, id, { ...input, updatedAt: now() })]);
  return c.json(contacts.firstRow(results[results.length - 1]));
});

contactRoutes.delete("/api/os/contacts/:id", async (c) => {
  assertAdmin(c.get("user"));
  const db = c.env.DB;
  const id = parseId(c);
  const previous = required(await contacts.byId(db, id), "Contact not found");
  // leads and deals hold contact ids without a foreign key, so unlink them in the same batch.
  await db.batch([
    db.prepare("UPDATE leads SET contact_id = NULL WHERE contact_id = ?").bind(id),
    db.prepare("UPDATE deals SET contact_id = NULL WHERE contact_id = ?").bind(id),
    contacts.remove(db, id),
    await audit(c, { action: "record.delete", entity: "contact", entityId: id, before: previous }),
  ]);
  return c.body(null, 204);
});
