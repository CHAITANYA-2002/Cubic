import type { MessageTemplate, SequenceRun } from "../../shared/outreach";
import { defineTable } from "../db/table";

// Outreach tables from migration 0005 section D. Contacts belong to M1 and are written here with
// raw SQL only for new Target accounts (the documented cross-write).

export const messageTemplates = defineTable<MessageTemplate>("message_templates", [
  ["id", "id", "int"],
  ["key", "key", "text"],
  ["name", "name", "text"],
  ["channel", "channel", "text"],
  ["stage", "stage", "text"],
  ["subject", "subject", "text"],
  ["body", "body", "text"],
  ["active", "active", "bool"],
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
]);

export const sequenceRuns = defineTable<SequenceRun>("sequence_runs", [
  ["id", "id", "int"],
  ["sequenceKey", "sequence_key", "text"],
  ["entity", "entity", "text"],
  ["entityId", "entity_id", "int"],
  ["anchorDate", "anchor_date", "text"],
  ["startedAt", "started_at", "text"],
  ["stoppedAt", "stopped_at", "text"],
  ["stopReason", "stop_reason", "text"],
  ["startedBy", "started_by", "ref"],
]);
