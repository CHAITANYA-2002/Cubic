import type { SequenceEntity } from "../../shared/outreach";
import { can, type Area } from "../../shared/team";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import { HttpError } from "../http";
import { assertMayTouch } from "../crm/access";

/** What a sequence needs to know about the record it runs on. */
export type EntityInfo = { entity: SequenceEntity; id: number; label: string; owner: number | null; clientId: number | null };

export const ENTITY_AREA: Record<SequenceEntity, Area> = { lead: "leads", deal: "pipeline", client: "clients", project: "projects" };

const QUERIES: Record<SequenceEntity, string> = {
  lead: "SELECT name, company, assigned_to AS owner, client_id FROM leads WHERE id = ?",
  deal: "SELECT title AS name, company, assigned_to AS owner, client_id FROM deals WHERE id = ?",
  client: "SELECT name, company, assigned_to AS owner, id AS client_id FROM clients WHERE id = ?",
  project: "SELECT name, '' AS company, lead_user_id AS owner, client_id FROM projects WHERE id = ?",
};

type Row = { name: string | null; company: string | null; owner: number | null; client_id: number | null };

const labelOf = (entity: SequenceEntity, row: Row) => {
  const name = row.name ?? "";
  const company = row.company ?? "";
  if (entity === "client") return company && company !== name ? `${company} · ${name}` : name || company;
  if (entity === "lead") return company ? `${name} · ${company}` : name;
  return name;
};

export async function entityInfo(db: D1Database, entity: SequenceEntity, id: number): Promise<EntityInfo | null> {
  const row = await db.prepare(QUERIES[entity]).bind(id).first<Row>();
  if (!row) return null;
  return { entity, id, label: labelOf(entity, row).slice(0, 200), owner: row.owner ?? null, clientId: row.client_id ?? null };
}

/** The record must exist, the role must open its section, and sales/delivery may only touch their own. */
export async function requireEntity(db: D1Database, user: UserRow, entity: SequenceEntity, id: number): Promise<EntityInfo> {
  if (!can(user.role, ENTITY_AREA[entity])) throw new HttpError(403, "Your role cannot open this section.");
  const info = await entityInfo(db, entity, id);
  if (!info) throw new HttpError(404, "Record not found");
  if (entity !== "project") assertMayTouch(user, info.owner);
  return info;
}
