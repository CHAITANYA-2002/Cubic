import { addDays } from "../../shared/billing";
import type { ActivityItem } from "../../shared/extras";
import type { AlertContext, AlertProvider } from "../os/registry-types";

const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

async function rows(ctx: AlertContext, sql: string, params: unknown[]): Promise<Array<Record<string, unknown>>> {
  return (await ctx.db.prepare(sql).bind(...params).all<Record<string, unknown>>()).results ?? [];
}

/** Sent quotes whose "valid until" date is within 3 days. Keyed by day: announced once a day. */
async function expiringQuotes(ctx: AlertContext): Promise<ActivityItem[]> {
  const found = await rows(
    ctx,
    `SELECT i.id, i.number, i.due_date, COALESCE(NULLIF(c.company, ''), c.name) AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id
      WHERE i.kind = 'quote' AND i.status = 'Sent' AND i.due_date BETWEEN ? AND ? ORDER BY i.due_date LIMIT 20`,
    [ctx.day, addDays(ctx.day, 3)],
  );
  return found.map((r) => ({
    key: `quote-expiring-${str(r.id)}-${ctx.day}`,
    kind: "quote-expiring",
    title: `Quote expires ${str(r.due_date) === ctx.day ? "today" : `on ${str(r.due_date)}`}: ${str(r.number)}`,
    detail: str(r.client),
    at: `${ctx.day}T03:30:00.000Z`,
    href: `/admin/invoices/${str(r.id)}`,
  }));
}

/** Quotes the client accepted or declined in the portal since the last poll. */
async function decidedQuotes(ctx: AlertContext): Promise<ActivityItem[]> {
  const found = await rows(
    ctx,
    `SELECT i.id, i.number, i.status, i.decided_at, i.decided_by, COALESCE(NULLIF(c.company, ''), c.name) AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id
      WHERE i.kind = 'quote' AND i.decided_at > ? AND i.decided_by LIKE 'Client portal:%' ORDER BY i.decided_at DESC LIMIT 20`,
    [ctx.since],
  );
  return found.map((r) => ({
    key: `quote-decided-${str(r.id)}`,
    kind: "quote-decided",
    title: `Quote ${str(r.status).toLowerCase()} in the portal: ${str(r.number)}`,
    detail: `${str(r.client)} · ${str(r.decided_by).replace("Client portal: ", "by ")}`,
    at: str(r.decided_at),
    href: `/admin/invoices/${str(r.id)}`,
  }));
}

/** Part-paid invoices past due. The core feed only covers fully unpaid (Sent) ones. */
async function overduePartPaid(ctx: AlertContext): Promise<ActivityItem[]> {
  const found = await rows(
    ctx,
    `SELECT i.id, i.number, i.due_date, COALESCE(NULLIF(c.company, ''), c.name) AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id
      WHERE i.kind = 'invoice' AND i.status = 'Part-paid' AND i.due_date != '' AND i.due_date < ? ORDER BY i.due_date LIMIT 20`,
    [ctx.day],
  );
  return found.map((r) => ({
    key: `overdue-${str(r.id)}-${ctx.day}`,
    kind: "invoice-overdue",
    title: `Overdue (part-paid): ${str(r.number)}`,
    detail: `${str(r.client)} · due ${str(r.due_date)}`,
    at: `${ctx.day}T03:30:00.000Z`,
    href: `/admin/invoices/${str(r.id)}`,
  }));
}

export const billingAlerts: AlertProvider[] = [
  { area: "invoices", run: expiringQuotes },
  { area: "invoices", run: decidedQuotes },
  { area: "invoices", run: overduePartPaid },
];
