import type { ChangeRequest, MilestoneApproval } from "../../shared/delivery";
import { defineTable } from "../db/table";

// Delivery tables from migration 0005 (section H). Read by other modules in SQL; written only here.

export const changeRequests = defineTable<ChangeRequest>("change_requests", [
  ["id", "id", "int"],
  ["projectId", "project_id", "int"],
  ["title", "title", "text"],
  ["description", "description", "text"],
  ["extraDays", "extra_days", "int"],
  ["currency", "currency", "text"],
  ["amount", "amount", "int"],
  ["status", "status", "text"],
  ["sentAt", "sent_at", "text"],
  ["decidedAt", "decided_at", "text"],
  ["decidedByName", "decided_by_name", "text"],
  ["decidedIpHash", "decided_ip_hash", "text"],
  ["decisionNote", "decision_note", "text"],
  ["milestoneId", "milestone_id", "text"],
  ["createdBy", "created_by", "ref"],
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
]);

/** ip_hash stays in the table; it is never mapped onto the row type, so it never reaches a browser. */
export const milestoneApprovals = defineTable<MilestoneApproval>("milestone_approvals", [
  ["id", "id", "int"],
  ["projectId", "project_id", "int"],
  ["milestoneId", "milestone_id", "text"],
  ["approvedByName", "approved_by_name", "text"],
  ["via", "via", "text"],
  ["note", "note", "text"],
  ["at", "at", "text"],
]);

export type TimeEntryRow = {
  id: number;
  projectId: number;
  userId: number;
  date: string;
  minutes: number;
  note: string;
  taskId: number | null;
  changeRequestId: number | null;
  createdAt: string;
};

export const timeEntries = defineTable<TimeEntryRow>("time_entries", [
  ["id", "id", "int"],
  ["projectId", "project_id", "int"],
  ["userId", "user_id", "int"],
  ["date", "date", "text"],
  ["minutes", "minutes", "int"],
  ["note", "note", "text"],
  ["taskId", "task_id", "ref"],
  ["changeRequestId", "change_request_id", "ref"],
  ["createdAt", "created_at", "text"],
]);
