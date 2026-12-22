import { Hono } from "hono";
import { backupPing, deskDoc, type HealthCheck } from "../../shared/reports";
import type { D1Database } from "../db/d1";
import { loadDoc, saveDoc } from "../docs";
import type { AppEnv, Bindings } from "../env";
import { HttpError, readJson } from "../http";
import { mailConfigured, sendMail } from "../mail";
import { loadSettings } from "../os/settings";
import { audit } from "../security/audit";
import { num, rows, str } from "./data";

// Setup and health card. Guarded by the "settings" area (owner and admin).

export const healthRoutes = new Hono<AppEnv>();

const BACKUP_STALE_DAYS = 7;

const check = (id: string, label: string, ok: boolean, detail: string, fixHref: string): HealthCheck => ({ id, label, ok, detail, fixHref });

function envChecks(env: Bindings): HealthCheck[] {
  return [
    check("mail", "Email sending", mailConfigured(env), mailConfigured(env) ? "Resend is configured. Send a test to confirm." : "Set RESEND_API_KEY and MAIL_FROM in Cloudflare.", "/admin/settings"),
    check("notify", "Team inbox for alerts", Boolean(env.NOTIFY_EMAIL), env.NOTIFY_EMAIL ? "New leads, calls and security alerts go to NOTIFY_EMAIL." : "Set NOTIFY_EMAIL so alerts reach you.", "/admin/settings"),
    check("ai", "Chatbot AI binding", Boolean(env.AI), env.AI ? "Workers AI is bound." : "No AI binding: the chatbot answers from the knowledge base only.", "/admin/chatbot"),
  ];
}

async function dataChecks(db: D1Database): Promise<HealthCheck[]> {
  const [hosts, unprotected, desk, settings] = await Promise.all([
    rows(db, "SELECT COUNT(*) AS n FROM users WHERE active = 1 AND takes_calls = 1"),
    rows(db, "SELECT name FROM users WHERE active = 1 AND role IN ('owner', 'admin') AND totp_enabled = 0 ORDER BY role = 'owner' DESC, name"),
    loadDoc(db, "desk", deskDoc),
    loadSettings(db),
  ]);
  const backupAge = desk.lastBackupAt ? Math.floor((Date.now() - Date.parse(desk.lastBackupAt)) / 86_400_000) : null;
  const names = unprotected.map((r) => str(r.name));
  return [
    check("host", "Someone takes calls", num(hosts[0]?.n) > 0, num(hosts[0]?.n) > 0 ? `${num(hosts[0]?.n)} bookable on /book.` : "Nobody is bookable, so /book shows no slots.", "/admin/team"),
    check("backup", "Recent backup", backupAge !== null && backupAge <= BACKUP_STALE_DAYS, backupAge === null ? "No Cubic Desk backup recorded yet." : `Last backup ${backupAge} day${backupAge === 1 ? "" : "s"} ago.`, "/admin/settings"),
    check("totp", "Two-factor sign-in for owner and admins", names.length === 0, names.length ? `Not on yet: ${names.join(", ")}.` : "On for every owner and admin.", "/admin/account"),
    check("payments", "Payment details on invoices", Boolean(settings.upiId || settings.accountNumber), settings.upiId || settings.accountNumber ? "Invoices show how to pay." : "Add a UPI ID or bank account.", "/admin/settings"),
  ];
}

healthRoutes.get("/api/os/health", async (c) => c.json([...envChecks(c.env), ...(await dataChecks(c.env.DB))]));

/** Sends one test email to NOTIFY_EMAIL (the team's own inbox, never a client). */
healthRoutes.post("/api/os/health/mail-test", async (c) => {
  if (!mailConfigured(c.env)) throw new HttpError(400, "Email is not configured: set RESEND_API_KEY and MAIL_FROM.");
  if (!c.env.NOTIFY_EMAIL) throw new HttpError(400, "Set NOTIFY_EMAIL first; the test goes there.");
  await sendMail(c.env, { to: c.env.NOTIFY_EMAIL, subject: "Cubic OS test email", text: `This is a test from Cubic OS, sent by ${c.get("user").name} at ${new Date().toISOString()}. If you can read it, alerts will reach you.` });
  return c.json({ sent: true, to: c.env.NOTIFY_EMAIL.replace(/^(.).*(@.*)$/, "$1•••$2") });
});

/** Cubic Desk reports a finished backup; the dashboard shows its age. */
healthRoutes.post("/api/os/health/backup", async (c) => {
  const { at } = backupPing.parse(await readJson(c));
  if (Date.parse(at) > Date.now() + 5 * 60_000) throw new HttpError(400, "That backup time is in the future.");
  await saveDoc(c.env.DB, "desk", { lastBackupAt: new Date(at).toISOString() });
  await (await audit(c, { action: "backup.recorded", entity: "backup", after: { at } })).run();
  return c.json({ lastBackupAt: new Date(at).toISOString() });
});
