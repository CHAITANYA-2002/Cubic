import { addDays, complianceDue, complianceThreshold, renewalThreshold } from "../../shared/care";
import type { ActivityItem } from "../../shared/extras";
import { scopeWhere } from "../crm/access";
import type { AlertContext, AlertProvider } from "../os/registry-types";
import { allRows, crossedAt, str } from "./common";
import { loadFilings, loadItems, loadProfile } from "./compliance";

// Bell and Desk alerts for M5. Keys carry the threshold, so each step is announced once.

const and = (where: string) => (where ? ` AND ${where}` : "");

async function slaBreaches({ db, user }: AlertContext): Promise<ActivityItem[]> {
  const scope = scopeWhere(user, "t.assigned_to");
  const rows = await allRows(
    db,
    `SELECT t.id, t.title, t.due_by, c.name AS client FROM tickets t LEFT JOIN clients c ON c.id = t.client_id
      WHERE t.status <> 'Resolved' AND t.first_response_at = '' AND t.due_by <> '' AND t.due_by < ?${and(scope.where)}
      ORDER BY t.due_by LIMIT 30`,
    [new Date().toISOString(), ...scope.params],
  );
  return rows.map((r) => ({
    key: `sla-${str(r.id)}`,
    kind: "sla-breach",
    title: `SLA breached: ${str(r.title)}`,
    detail: `${str(r.client)} · no reply since ${new Date(str(r.due_by)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST`,
    at: str(r.due_by),
    href: `/admin/care/${str(r.id)}`,
  }));
}

async function newPortalTickets({ db, user, since }: AlertContext): Promise<ActivityItem[]> {
  const scope = scopeWhere(user, "t.assigned_to");
  const rows = await allRows(
    db,
    `SELECT t.id, t.title, t.requester_name, t.opened_at, c.name AS client FROM tickets t LEFT JOIN clients c ON c.id = t.client_id
      WHERE t.source = 'Portal' AND t.opened_at > ?${and(scope.where)} ORDER BY t.opened_at DESC LIMIT 30`,
    [since, ...scope.params],
  );
  return rows.map((r) => ({
    key: `ticket-${str(r.id)}`,
    kind: "ticket-new",
    title: `New request: ${str(r.title)}`,
    detail: [r.client, r.requester_name].map(str).filter(Boolean).join(" · "),
    at: str(r.opened_at),
    href: `/admin/care/${str(r.id)}`,
  }));
}

/** Renewals due within 14 days (or up to 30 days overdue) in one register. */
async function renewalsDue({ db, day }: AlertContext, firm: boolean): Promise<ActivityItem[]> {
  const rows = await allRows(
    db,
    `SELECT r.id, r.name, r.kind, r.next_renewal, r.auto_renew, c.name AS client FROM renewals r LEFT JOIN clients c ON c.id = r.client_id
      WHERE r.status = 'Active' AND r.client_id IS ${firm ? "" : "NOT "}NULL AND r.next_renewal <> '' AND r.next_renewal BETWEEN ? AND ?
      ORDER BY r.next_renewal LIMIT 50`,
    [addDays(day, -30), addDays(day, 14)],
  );
  return rows.flatMap((r) => {
    const due = str(r.next_renewal);
    const threshold = renewalThreshold(due, day);
    if (threshold === null) return [];
    const item: ActivityItem = {
      key: `renewal-${str(r.id)}-${threshold}`,
      kind: "renewal-due",
      title: `${due < day ? "Renewal overdue" : "Renewal due"}: ${str(r.name)}`,
      detail: [firm ? "CubicTech" : str(r.client), str(r.kind), `due ${due}`, r.auto_renew ? "auto-renews" : "manual"].filter(Boolean).join(" · "),
      at: crossedAt(due, threshold, day),
      href: firm ? "/admin/compliance?view=subscriptions" : "/admin/care?view=assets",
    };
    return [item];
  });
}

/** Unfiled statutory items at their lead time, then 2 days out. */
async function complianceDueAlerts({ db, day }: AlertContext): Promise<ActivityItem[]> {
  const [items, filings, profile] = await Promise.all([loadItems(db), loadFilings(db), loadProfile(db)]);
  const horizon = Math.max(2, ...items.map((item) => item.leadDays));
  const due = complianceDue({ items, filings, profile, from: addDays(day, -60), to: addDays(day, horizon) });
  return due.flatMap((entry) => {
    if (entry.filing) return [];
    const threshold = complianceThreshold(entry.dueDate, day, entry.leadDays);
    if (threshold === null) return [];
    const item: ActivityItem = {
      key: `compliance-${entry.key}-${entry.period}-${threshold}`,
      kind: "compliance-due",
      title: `${entry.dueDate < day ? "Overdue" : "Due"}: ${entry.name}`,
      detail: `Period ${entry.period} · due ${entry.dueDate}`,
      at: crossedAt(entry.dueDate, threshold, day),
      href: "/admin/compliance?view=due",
    };
    return [item];
  });
}

/** Care alerts go to anyone with "care"; statutory and subscription alerts only to "compliance". */
export const careAlerts: AlertProvider[] = [
  {
    area: "care",
    run: async (ctx) => [...(await slaBreaches(ctx)), ...(await newPortalTickets(ctx)), ...(await renewalsDue(ctx, false))],
  },
  {
    area: "compliance",
    run: async (ctx) => [...(await complianceDueAlerts(ctx)), ...(await renewalsDue(ctx, true))],
  },
];
