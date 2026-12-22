import { Hono } from "hono";
import { z } from "zod";
import type { AuditEntry, AuditPage } from "../../shared/reports";
import type { AppEnv } from "../env";

// The audit log reader (owner only, via the "audit" area guard). Rows older than two years are
// pruned lazily on read.

export const auditRoutes = new Hono<AppEnv>();

export const AUDIT_PAGE_SIZE = 100;
export const AUDIT_RETENTION_DAYS = 730;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const auditQuery = z.object({
  userId: z.coerce.number().int().positive().optional(),
  entity: z.string().trim().max(40).optional(),
  action: z.string().trim().max(60).optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  before: z.coerce.number().int().positive().optional(),
});
export type AuditQuery = z.infer<typeof auditQuery>;

/** WHERE clause and parameters for the filters given. Dates are whole days, both inclusive. */
export function auditFilter(q: AuditQuery): { where: string; params: unknown[] } {
  const parts: Array<[string, unknown] | null> = [
    q.userId ? ["user_id = ?", q.userId] : null,
    q.entity ? ["entity = ?", q.entity] : null,
    q.action ? ["action LIKE ?", `${q.action.replace(/[%_]/g, "")}%`] : null,
    q.from ? ["at >= ?", `${q.from}T00:00:00`] : null,
    q.to ? ["at <= ?", `${q.to}T23:59:59.999Z`] : null,
    q.before ? ["id < ?", q.before] : null,
  ];
  const present = parts.filter((p): p is [string, unknown] => p !== null);
  return { where: present.length ? `WHERE ${present.map(([sql]) => sql).join(" AND ")}` : "", params: present.map(([, value]) => value) };
}

type Row = { id: number; at: string; user_id: number | null; user_name: string; ip_hash: string; action: string; entity: string; entity_id: string; before_json: string; after_json: string };

const toEntry = (r: Row): AuditEntry => ({
  id: Number(r.id),
  at: r.at,
  userId: r.user_id === null ? null : Number(r.user_id),
  userName: r.user_name,
  ipHash: (r.ip_hash || "").slice(0, 8),
  action: r.action,
  entity: r.entity,
  entityId: r.entity_id,
  before: r.before_json,
  after: r.after_json,
});

auditRoutes.get("/api/os/audit", async (c) => {
  const db = c.env.DB;
  const query = auditQuery.parse(c.req.query());
  const cutoff = new Date(Date.now() - AUDIT_RETENTION_DAYS * 86_400_000).toISOString();
  await db.prepare("DELETE FROM audit_log WHERE at < ?").bind(cutoff).run();
  const { where, params } = auditFilter(query);
  const { results } = await db.prepare(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ${AUDIT_PAGE_SIZE + 1}`).bind(...params).all<Row>();
  const entries = results.slice(0, AUDIT_PAGE_SIZE).map(toEntry);
  const page: AuditPage = { entries, nextBefore: results.length > AUDIT_PAGE_SIZE ? entries[entries.length - 1].id : null };
  return c.json(page);
});

/** Distinct actions and entities, for the filter menus. */
auditRoutes.get("/api/os/audit/facets", async (c) => {
  const db = c.env.DB;
  const [actions, entities] = await Promise.all([
    db.prepare("SELECT DISTINCT action FROM audit_log ORDER BY action").all<{ action: string }>(),
    db.prepare("SELECT DISTINCT entity FROM audit_log WHERE entity <> '' ORDER BY entity").all<{ entity: string }>(),
  ]);
  return c.json({ actions: actions.results.map((r) => r.action), entities: entities.results.map((r) => r.entity) });
});
