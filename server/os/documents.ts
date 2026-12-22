import { Hono, type Context } from "hono";
import { documentInputV2, documentPatchInput, type ClientDocumentV2 } from "../../shared/delivery";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { HttpError, parseId, readJson } from "../http";
import { assertAdmin } from "../crm/access";
import { audit } from "../security/audit";
import { assertClientExists, now, required } from "./records";

/** Client documents (links to contracts, SOWs, briefs). Guarded by the "clients" area. */
export const documentRoutes = new Hono<AppEnv>();

type Row = Record<string, unknown>;
const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

async function all(db: D1Database, sql: string, params: unknown[]): Promise<Row[]> {
  return (await db.prepare(sql).bind(...params).all<Row>()).results ?? [];
}

const docFromRow = (r: Row): ClientDocumentV2 => ({
  id: Number(r.id),
  clientId: Number(r.client_id),
  title: str(r.title),
  kind: str(r.kind) as ClientDocumentV2["kind"],
  url: str(r.url),
  docDate: str(r.doc_date),
  visibleInPortal: Boolean(r.visible_in_portal),
  projectId: r.project_id === null || r.project_id === undefined ? null : Number(r.project_id),
  createdAt: str(r.created_at),
});

function docIdParam(c: Context<AppEnv>): number {
  const docId = Number(c.req.param("docId"));
  if (!Number.isInteger(docId) || docId <= 0) throw new HttpError(400, "Bad document id");
  return docId;
}

/** A document may only point at a project of the same client. */
async function assertProjectOfClient(db: D1Database, clientId: number, projectId: number | null | undefined) {
  if (!projectId) return;
  const row = await db.prepare("SELECT 1 FROM projects WHERE id = ? AND client_id = ?").bind(projectId, clientId).first();
  if (!row) throw new HttpError(400, "That project belongs to another client.");
}

async function loadDoc(db: D1Database, clientId: number, docId: number): Promise<ClientDocumentV2> {
  const row = await db.prepare("SELECT * FROM client_documents WHERE id = ? AND client_id = ?").bind(docId, clientId).first<Row>();
  return docFromRow(required(row));
}

documentRoutes.get("/api/os/clients/:id/documents", async (c) => {
  const id = parseId(c);
  const rows = await all(c.env.DB, "SELECT * FROM client_documents WHERE client_id = ? ORDER BY doc_date DESC, id DESC", [id]);
  return c.json(rows.map(docFromRow));
});

documentRoutes.post("/api/os/clients/:id/documents", async (c) => {
  const db = c.env.DB;
  const clientId = parseId(c);
  await assertClientExists(db, clientId);
  const input = documentInputV2.parse(await readJson(c));
  await assertProjectOfClient(db, clientId, input.projectId);
  const row = await db
    .prepare(
      "INSERT INTO client_documents (client_id, title, kind, url, doc_date, visible_in_portal, project_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *",
    )
    .bind(clientId, input.title, input.kind, input.url, input.docDate, input.visibleInPortal ? 1 : 0, input.projectId, now())
    .first<Row>();
  return c.json(docFromRow(required(row)), 201);
});

/** Edit a link, or share it in (or hide it from) the client portal. */
documentRoutes.patch("/api/os/clients/:id/documents/:docId", async (c) => {
  const db = c.env.DB;
  const clientId = parseId(c);
  const docId = docIdParam(c);
  const previous = await loadDoc(db, clientId, docId);
  const input = documentPatchInput.parse(await readJson(c));
  const next = { ...previous, ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) } as ClientDocumentV2;
  await assertProjectOfClient(db, clientId, next.projectId);
  const row = await db
    .prepare("UPDATE client_documents SET title = ?, kind = ?, url = ?, doc_date = ?, visible_in_portal = ?, project_id = ? WHERE id = ? AND client_id = ? RETURNING *")
    .bind(next.title, next.kind, next.url, next.docDate, next.visibleInPortal ? 1 : 0, next.projectId, docId, clientId)
    .first<Row>();
  return c.json(docFromRow(required(row)));
});

/** Admin only, and audited: sales and delivery share the clients area but may not remove records. */
documentRoutes.delete("/api/os/clients/:id/documents/:docId", async (c) => {
  assertAdmin(c.get("user"));
  const db = c.env.DB;
  const clientId = parseId(c);
  const docId = docIdParam(c);
  const previous = await loadDoc(db, clientId, docId);
  const [result] = await db.batch([
    db.prepare("DELETE FROM client_documents WHERE id = ? AND client_id = ?").bind(docId, clientId),
    await audit(c, { action: "record.delete", entity: "client_document", entityId: docId, before: previous }),
  ]);
  if (result.meta.changes === 0) throw new HttpError(404, "Not found");
  return c.body(null, 204);
});
