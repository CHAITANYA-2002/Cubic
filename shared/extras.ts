import { z } from "zod";

// ---- Client documents ----

export const DOCUMENT_KINDS = ["Contract", "SOW", "NDA", "Proposal", "Brief", "Design", "Credentials note", "Other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export type ClientDocument = {
  id: number;
  clientId: number;
  title: string;
  kind: DocumentKind;
  url: string;
  docDate: string;
  createdAt: string;
};

export const documentInput = z.object({
  title: z.string().trim().min(2, "Give the document a name").max(160),
  kind: z.enum(DOCUMENT_KINDS).default("Other"),
  url: z
    .string()
    .trim()
    .url("Paste a full link, starting with https://")
    .max(1000)
    .refine((value) => /^https?:\/\//i.test(value), "Only http(s) links"),
  docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").or(z.literal("")).optional().default(""),
});

// ---- Recurring invoices ----

export type RecurringRule = { invoiceId: number; dayOfMonth: number; lastMonth: string; active: boolean };

export const recurringInput = z.object({
  active: z.boolean(),
  dayOfMonth: z.coerce.number().int().min(1).max(28).default(1),
});

/** "2026-12-22" → "2026-12". */
export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

/** Rules that should issue a draft today: active, not yet issued this month, and the day has come. */
export function dueRules(rules: RecurringRule[], today: string): RecurringRule[] {
  const month = monthOf(today);
  const day = Number(today.slice(8, 10));
  return rules.filter((rule) => rule.active && rule.lastMonth !== month && day >= rule.dayOfMonth);
}

/** Moves the gap between issue and due date onto a new issue date. Returns "" when there was no due date. */
export function shiftDueDate(issueDate: string, dueDate: string, newIssueDate: string): string {
  if (!dueDate || !issueDate) return "";
  const gap = Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${issueDate}T00:00:00Z`);
  if (!Number.isFinite(gap) || gap < 0) return "";
  return new Date(Date.parse(`${newIssueDate}T00:00:00Z`) + gap).toISOString().slice(0, 10);
}

// ---- Search and activity ----

export type SearchHit = {
  kind: "lead" | "deal" | "client" | "contact" | "project" | "invoice" | "person" | "task" | "ticket";
  id: number;
  title: string;
  detail: string;
  href: string;
};

export type ActivityItem = {
  key: string;
  kind:
    | "lead"
    | "call"
    | "chat"
    | "invoice-paid"
    | "invoice-overdue"
    | "task-due"
    | "lead-waiting"
    | "quote-expiring"
    | "quote-decided"
    | "change-decided"
    | "milestone-approved"
    | "project-silent"
    | "client-owes"
    | "ticket-new"
    | "sla-breach"
    | "renewal-due"
    | "compliance-due"
    | "security";
  title: string;
  detail: string;
  at: string;
  href: string;
};

export type ActivityFeed = { now: string; items: ActivityItem[] };
