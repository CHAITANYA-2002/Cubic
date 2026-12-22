import type { CreditNote, Payment } from "../../shared/billing";
import { defineTable } from "../db/table";

/** Payments received against an invoice (migration 0005, section F). Amounts in the invoice currency. */
export const payments = defineTable<Payment>("payments", [
  ["id", "id", "int"],
  ["invoiceId", "invoice_id", "int"],
  ["clientId", "client_id", "int"],
  ["date", "date", "text"],
  ["amount", "amount", "real"],
  ["tds", "tds", "real"],
  ["method", "method", "text"],
  ["reference", "reference", "text"],
  ["inrReceived", "inr_received", "real"],
  ["bankChargesInr", "bank_charges_inr", "real"],
  ["firaRef", "fira_ref", "text"],
  ["tdsCertificate", "tds_certificate", "bool"],
  ["notes", "notes", "text"],
  ["createdBy", "created_by", "ref"],
  ["createdAt", "created_at", "text"],
]);

/** Credit notes, numbered in their own series per financial year. */
export const creditNotes = defineTable<CreditNote>("credit_notes", [
  ["id", "id", "int"],
  ["number", "number", "text"],
  ["invoiceId", "invoice_id", "int"],
  ["clientId", "client_id", "int"],
  ["issueDate", "issue_date", "text"],
  ["reason", "reason", "text"],
  ["items", "items", "json"],
  ["gstMode", "gst_mode", "text"],
  ["gstRate", "gst_rate", "real"],
  ["currency", "currency", "text"],
  ["fxToInr", "fx_to_inr", "real"],
  ["placeOfSupply", "place_of_supply", "text"],
  ["createdBy", "created_by", "ref"],
  ["createdAt", "created_at", "text"],
]);
