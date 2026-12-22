import { Hono } from "hono";
import { settingsInput, todayIso, type Settings } from "../../shared/os";
import { can } from "../../shared/team";
import type { AppEnv } from "../env";
import { activity, bookings, chats, clients, deals, expenses, invoices, kbEntries, leads, projects, publicUser, subscribers, tasks, timeline, users } from "../db/tables";
import type { D1Database } from "../db/d1";
import { HttpError, readJson } from "../http";
import { audit, maskTail } from "../security/audit";
import { loadSite } from "../site/settings";
import { loadSettings, saveSettings } from "./settings";

/** Backup export and firm settings. Mounted behind requireUser; both check the role in the handler. */
export const backupRoutes = new Hono<AppEnv>();

// Tables added by later migrations, exported as stored rows. Secrets and hashes are dropped: the
// audit log keeps no IP or browser hash, users keep no TOTP secret or recovery codes.
const RAW_TABLES = [
  "openings",
  "candidates",
  "people",
  "campaigns",
  "client_documents",
  "contacts",
  "deal_stage_history",
  "message_templates",
  "sequence_runs",
  "payments",
  "credit_notes",
  "change_requests",
  "milestone_approvals",
  "time_entries",
  "care_plans",
  "tickets",
  "renewals",
  "compliance_items",
  "compliance_filings",
  "goals",
  "reviews",
] as const;

const raw = async (db: D1Database, table: string) => (await db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()).results ?? [];

/** The audit log is owner-only (the "audit" area); an admin's export leaves it out. */
const auditRows = async (db: D1Database, includeAudit: boolean) =>
  includeAudit ? ((await db.prepare("SELECT id, at, user_id, user_name, action, entity, entity_id, before_json, after_json FROM audit_log ORDER BY id").all()).results ?? []) : [];

async function extraTables(db: D1Database, includeAudit: boolean) {
  const [rows, auditLog] = await Promise.all([Promise.all(RAW_TABLES.map((table) => raw(db, table))), auditRows(db, includeAudit)]);
  return { tables: Object.fromEntries(RAW_TABLES.map((table, i) => [table, rows[i]])), auditLog };
}

/** Full backup of every table, owner/admin only. */
backupRoutes.get("/api/os/export", async (c) => {
  if (!can(c.get("user").role, "settings")) throw new HttpError(403, "Only an owner or admin can export a backup.");
  const db = c.env.DB;
  const [leadRows, dealRows, clientRows, projectRows, invoiceRows, activityRows, settings, counters, site, subscriberRows, userRows, timelineRows, taskRows, bookingRows, chatRows, kbRows, expenseRows, docs] =
    await Promise.all([
      leads.all(db),
      deals.all(db),
      clients.all(db),
      projects.all(db),
      invoices.all(db),
      activity.all(db),
      loadSettings(db),
      db.prepare("SELECT key, value FROM counters").all<{ key: string; value: number }>(),
      loadSite(db),
      subscribers.all(db),
      users.all(db),
      timeline.all(db),
      tasks.all(db),
      bookings.all(db),
      chats.all(db),
      kbEntries.all(db),
      expenses.all(db),
      db.prepare("SELECT key, data FROM app_docs").all<{ key: string; data: string }>(),
    ]);
  const seq = Object.fromEntries(counters.results.map((row) => [row.key, row.value]));
  const [{ tables, auditLog }, recurringRows] = await Promise.all([extraTables(db, can(c.get("user").role, "audit")), db.prepare("SELECT * FROM recurring_invoices").all().then((r) => r.results ?? [])]);
  await (await audit(c, { action: "export.download", entity: "backup" })).run();
  c.header("Content-Disposition", `attachment; filename="cubic-os-backup-${todayIso()}.json"`);
  return c.json({
    leads: leadRows,
    deals: dealRows,
    clients: clientRows.map(({ portalToken: _token, ...client }) => client),
    projects: projectRows,
    invoices: invoiceRows,
    activity: activityRows,
    settings,
    seq,
    site,
    subscribers: subscriberRows,
    team: userRows.map(publicUser),
    timeline: timelineRows,
    tasks: taskRows,
    calls: bookingRows.map(({ manageToken: _token, ...call }) => call),
    chats: chatRows.map(({ ipHash: _hash, ...chat }) => chat),
    knowledge: kbRows,
    expenses: expenseRows,
    documents: Object.fromEntries(docs.results.map((row) => [row.key, JSON.parse(row.data)])),
    hiring: { openings: tables.openings, candidates: tables.candidates },
    people: tables.people,
    campaigns: tables.campaigns,
    clientDocuments: tables.client_documents,
    recurringInvoices: recurringRows,
    owner: Object.fromEntries(RAW_TABLES.filter((t) => !["openings", "candidates", "people", "campaigns", "client_documents"].includes(t)).map((t) => [t, tables[t]])),
    auditLog,
  });
});

const PAYMENT_FIELDS = ["bankName", "accountName", "accountNumber", "ifsc", "upiId"] as const;

/** Settings as recorded in the audit log: account numbers and UPI IDs masked to their last four. */
const maskedSettings = (s: Settings) => ({ ...s, accountNumber: maskTail(s.accountNumber), upiId: maskTail(s.upiId) });

backupRoutes.put("/api/os/settings", async (c) => {
  if (!can(c.get("user").role, "settings")) throw new HttpError(403, "Only an owner or admin can change settings.");
  const db = c.env.DB;
  const settings = settingsInput.parse(await readJson(c));
  const before = await loadSettings(db);
  const paymentChanged = PAYMENT_FIELDS.some((field) => before[field] !== settings[field]);
  await saveSettings(db, settings);
  const rows = [await audit(c, { action: "settings.update", entity: "settings", before: maskedSettings(before), after: maskedSettings(settings) })];
  // A separate row drives the dashboard's red "payment details changed" banner and the security alert.
  if (paymentChanged) {
    const pick = (s: Settings) => Object.fromEntries(PAYMENT_FIELDS.map((field) => [field, field === "accountNumber" || field === "upiId" ? maskTail(s[field]) : s[field]]));
    rows.push(await audit(c, { action: "settings.payment_details", entity: "settings", before: pick(before), after: pick(settings) }));
  }
  await db.batch(rows);
  return c.json(settings);
});
