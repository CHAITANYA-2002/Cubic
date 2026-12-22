import { Hono } from "hono";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { clients, deals, invoices, projects } from "../db/tables";
import { HttpError, parseId } from "../http";
import { assertAdmin, assertMayTouch } from "../crm/access";
import { audit } from "../security/audit";

type Collection = "deals" | "clients" | "projects" | "invoices";

const exists = async (db: D1Database, sql: string, id: number) => Boolean(await db.prepare(sql).bind(id).first());

/** Why a row may not be deleted, or null when it can go. Mirrors the rules of the old document store. */
const blockers: Record<Collection, (db: D1Database, id: number) => Promise<string | null>> = {
  deals: async () => null,
  projects: async (db, id) =>
    (await exists(db, "SELECT 1 FROM invoices WHERE project_id = ? LIMIT 1", id)) ? "This project has invoices. Remove them first." : null,
  invoices: async (db, id) => {
    const row = await db.prepare("SELECT kind, number FROM invoices WHERE id = ?").bind(id).first<{ kind: string; number: string }>();
    if (row?.kind === "invoice" && row.number) return "Issued invoices are kept for GST records. Mark it Cancelled instead.";
    return (await exists(db, "SELECT 1 FROM payments WHERE invoice_id = ? LIMIT 1", id)) ? "This invoice has payments recorded. Remove them first." : null;
  },
  clients: async (db, id) => {
    const used = await exists(
      db,
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM projects WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM invoices WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM deals WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM payments WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM credit_notes WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM care_plans WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM tickets WHERE client_id = ?1)
         OR EXISTS (SELECT 1 FROM renewals WHERE client_id = ?1)`,
      id,
    );
    return used ? "This account has deals, projects, invoices, payments, care plans, tickets or renewals. Remove those first." : null;
  },
};

const tables = { deals, clients, projects, invoices };

/** Timeline entity for each collection; invoices have no timeline of their own. */
const timelineEntity: Record<Collection, string | null> = { deals: "deal", clients: "client", projects: "project", invoices: null };

const clearTimeline = (db: D1Database, key: Collection, id: number) => {
  const entity = timelineEntity[key];
  return entity ? [db.prepare("DELETE FROM timeline WHERE entity = ? AND entity_id = ?").bind(entity, id)] : [];
};

export const deleteRoutes = new Hono<AppEnv>();

(Object.keys(blockers) as Collection[]).forEach((key) => {
  deleteRoutes.delete(`/api/os/${key}/:id`, async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const user = c.get("user");
    const before = await tables[key].byId(db, id);
    if (!before) throw new HttpError(404, "Not found");
    if (key === "deals") assertMayTouch(user, (before as { assignedTo: number | null }).assignedTo);
    else assertAdmin(user);
    const blocked = await blockers[key](db, id);
    if (blocked) throw new HttpError(409, blocked);
    // Portal tokens never go into the audit log.
    const { portalToken: _token, ...snapshot } = before as typeof before & { portalToken?: string };
    const [result] = await db.batch([
      tables[key].remove(db, id),
      await audit(c, { action: "record.delete", entity: key.slice(0, -1), entityId: id, before: snapshot }),
      ...clearTimeline(db, key, id),
    ]);
    if (result.meta.changes === 0) throw new HttpError(404, "Not found");
    return c.body(null, 204);
  });
});
