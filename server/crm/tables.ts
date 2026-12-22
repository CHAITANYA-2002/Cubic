import type { Contact } from "../../shared/accounts";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import type { RawSql } from "../db/sql";
import { placeholder } from "../db/sql";
import { defineTable } from "../db/table";

// M1 tables from migration 0005 (section A and C). Columns are fixed by the migration.

export const contacts = defineTable<Contact>("contacts", [
  ["id", "id", "int"],
  ["clientId", "client_id", "int"],
  ["name", "name", "text"],
  ["role", "role", "text"],
  ["email", "email", "text"],
  ["phone", "phone", "text"],
  ["linkedin", "linkedin", "text"],
  ["isPrimary", "is_primary", "bool"],
  ["isBilling", "is_billing", "bool"],
  ["isDecisionMaker", "is_decision_maker", "bool"],
  ["notes", "notes", "text"],
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
]);

/**
 * One deal_stage_history row for the caller's batch. `dealId` may be a SQL fragment, e.g.
 * last_insert_rowid() straight after the deal insert.
 */
export function stageHistoryEntry(db: D1Database, dealId: number | RawSql, fromStage: string, toStage: string, at: string, userId: number | null): D1PreparedStatement {
  const deal = placeholder(dealId);
  return db
    .prepare(`INSERT INTO deal_stage_history (deal_id, from_stage, to_stage, at, user_id) VALUES (${deal.text}, ?, ?, ?, ?)`)
    .bind(...deal.params, fromStage, toStage, at, userId);
}
