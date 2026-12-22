import type { CarePlan, ComplianceFiling, ComplianceItem, Renewal, Ticket } from "../../shared/care";
import { defineTable } from "../db/table";

// M5 tables from migration 0005 section I. Field names match the camelCase types in shared/care.ts.

export const carePlans = defineTable<CarePlan>("care_plans", [
  ["id", "id", "int"],
  ["clientId", "client_id", "int"],
  ["projectId", "project_id", "ref"],
  ["tier", "tier", "text"],
  ["currency", "currency", "text"],
  ["monthlyAmount", "monthly_amount", "int"],
  ["responseHours", "response_hours", "int"],
  ["includedMinutes", "included_minutes", "int"],
  ["startDate", "start_date", "text"],
  ["renewalDate", "renewal_date", "text"],
  ["recurringInvoiceId", "recurring_invoice_id", "ref"],
  ["status", "status", "text"],
  ["notes", "notes", "text"],
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
]);

export const tickets = defineTable<Ticket>("tickets", [
  ["id", "id", "int"],
  ["clientId", "client_id", "int"],
  ["projectId", "project_id", "ref"],
  ["carePlanId", "care_plan_id", "ref"],
  ["title", "title", "text"],
  ["body", "body", "text"],
  ["priority", "priority", "text"],
  ["status", "status", "text"],
  ["source", "source", "text"],
  ["requesterName", "requester_name", "text"],
  ["assignedTo", "assigned_to", "ref"],
  ["log", "log", "json"],
  ["openedAt", "opened_at", "text"],
  ["dueBy", "due_by", "text"],
  ["firstResponseAt", "first_response_at", "text"],
  ["resolvedAt", "resolved_at", "text"],
  ["minutes", "minutes", "int"],
  ["updatedAt", "updated_at", "text"],
]);

export const renewals = defineTable<Renewal>("renewals", [
  ["id", "id", "int"],
  ["clientId", "client_id", "ref"],
  ["projectId", "project_id", "ref"],
  ["kind", "kind", "text"],
  ["name", "name", "text"],
  ["provider", "provider", "text"],
  ["url", "url", "text"],
  ["accountOwner", "account_owner", "text"],
  ["billedTo", "billed_to", "text"],
  ["currency", "currency", "text"],
  ["amount", "amount", "int"],
  ["cycle", "cycle", "text"],
  ["nextRenewal", "next_renewal", "text"],
  ["autoRenew", "auto_renew", "bool"],
  ["paymentLabel", "payment_label", "text"],
  ["vaultRef", "vault_ref", "text"],
  ["cancelUrl", "cancel_url", "text"],
  ["status", "status", "text"],
  ["notes", "notes", "text"],
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
]);

// `schedule` is a JSON object; it is always written explicitly, so the json encoder's [] default never applies.
export const complianceItems = defineTable<ComplianceItem>("compliance_items", [
  ["id", "id", "int"],
  ["key", "key", "text"],
  ["name", "name", "text"],
  ["schedule", "schedule", "json"],
  ["appliesWhen", "applies_when", "text"],
  ["active", "active", "bool"],
  ["leadDays", "lead_days", "int"],
  ["notes", "notes", "text"],
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
]);

export const complianceFilings = defineTable<ComplianceFiling>("compliance_filings", [
  ["id", "id", "int"],
  ["itemId", "item_id", "int"],
  ["period", "period", "text"],
  ["dueDate", "due_date", "text"],
  ["filedOn", "filed_on", "text"],
  ["reference", "reference", "text"],
  ["filedBy", "filed_by", "ref"],
  ["createdAt", "created_at", "text"],
]);
