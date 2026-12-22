import type { Context } from "hono";
import { setCookie } from "hono/cookie";
import { AREAS, can, type Me } from "../../shared/team";
import type { D1Database } from "../db/d1";
import { users, type UserRow } from "../db/tables";
import type { AppEnv } from "../env";
import { notifyTeam } from "../mail";
import { auditAs, type AuditInput } from "./audit";
import { ipHash, uaHash } from "./ip";
import { createSession, SESSION_COOKIE, SESSION_TTL_SECONDS } from "./session";

// Sign-in hardening: per-account lockout, new-device alerts and the shared "finish signing in" step
// used by both the password and the TOTP routes. The TOTP columns are read with raw SQL here so they
// never reach UserRow or publicUser.

export const LOCK_AFTER_FAILURES = 10;
export const LOCK_MINUTES = 15;

export type Security = { totpSecret: string; totpEnabled: boolean; recoveryCodes: string; failedLogins: number; lockedUntil: string };

const isLocalHost = (c: Context) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(c.req.url).hostname);

export const cookieOptions = (c: Context) => ({
  path: "/",
  httpOnly: true,
  secure: !isLocalHost(c),
  sameSite: "Strict" as const,
});

export const toMe = (user: UserRow, expiresAt: number): Me => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  takesCalls: user.takesCalls,
  availability: user.availability,
  areas: AREAS.filter((area) => can(user.role, area)),
  expiresAt: new Date(expiresAt).toISOString(),
});

export async function loadSecurity(db: D1Database, userId: number): Promise<Security | null> {
  const row = await db
    .prepare("SELECT totp_secret, totp_enabled, recovery_codes, failed_logins, locked_until FROM users WHERE id = ?")
    .bind(userId)
    .first<{ totp_secret: string; totp_enabled: number; recovery_codes: string; failed_logins: number; locked_until: string }>();
  if (!row) return null;
  return {
    totpSecret: row.totp_secret ?? "",
    totpEnabled: Boolean(row.totp_enabled),
    recoveryCodes: row.recovery_codes ?? "[]",
    failedLogins: Number(row.failed_logins ?? 0),
    lockedUntil: row.locked_until ?? "",
  };
}

export const isLocked = (security: Pick<Security, "lockedUntil"> | null, now = Date.now()) => Boolean(security?.lockedUntil && Date.parse(security.lockedUntil) > now);

const actorOf = (user: Pick<UserRow, "id" | "name">) => ({ id: user.id, name: user.name });

export const auditUser = (c: Context<AppEnv>, user: Pick<UserRow, "id" | "name">, input: AuditInput) => auditAs(c, actorOf(user), input);

/**
 * One failed password or code for a known account. The tenth in a row locks the account for 15
 * minutes, audits it and emails the team inbox.
 */
export async function recordFailure(c: Context<AppEnv>, user: UserRow, reason: string): Promise<void> {
  const db = c.env.DB;
  const row = await db.prepare("UPDATE users SET failed_logins = failed_logins + 1 WHERE id = ? RETURNING failed_logins").bind(user.id).first<{ failed_logins: number }>();
  const failures = Number(row?.failed_logins ?? 0);
  const statements = [await auditUser(c, user, { action: "auth.login_failed", entity: "user", entityId: user.id, after: { reason } })];
  if (failures >= LOCK_AFTER_FAILURES) {
    const until = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
    statements.push(db.prepare("UPDATE users SET failed_logins = 0, locked_until = ? WHERE id = ?").bind(until, user.id));
    statements.push(await auditUser(c, user, { action: "auth.lockout", entity: "user", entityId: user.id, after: { until, failures } }));
  }
  await db.batch(statements);
  if (failures >= LOCK_AFTER_FAILURES) {
    await notifyTeam(c.env, `Cubic OS: ${user.name}'s account is locked`, `${failures} failed sign-in attempts in a row. The account is locked for ${LOCK_MINUTES} minutes. If this was not ${user.name}, review the audit log.`);
  }
}

/** A failed attempt that names no known account: audited without a user. */
export async function recordUnknownFailure(c: Context<AppEnv>, email: string): Promise<void> {
  await (await auditAs(c, { id: null, name: "Unknown account" }, { action: "auth.login_failed", entity: "user", after: { email: email.slice(0, 254) } })).run();
}

/** True when the user has signed in before but never from this IP hash + browser pair. */
async function isNewDevice(c: Context<AppEnv>, userId: number): Promise<boolean> {
  const [ip, ua] = await Promise.all([ipHash(c), uaHash(c)]);
  const row = await c.env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(ip_hash = ? AND ua = ?), 0) AS same FROM audit_log WHERE user_id = ? AND action = 'auth.login'")
    .bind(ip, ua, userId)
    .first<{ total: number; same: number }>();
  return Number(row?.total ?? 0) > 0 && Number(row?.same ?? 0) === 0;
}

/** Clears failures, stamps the sign-in, audits it (and a new device), then sets the session cookie. */
export async function completeSignIn(c: Context<AppEnv>, user: UserRow, method: "password" | "totp" | "recovery"): Promise<Me> {
  const db = c.env.DB;
  const now = Date.now();
  const newDevice = await isNewDevice(c, user.id);
  const statements = [
    db.prepare("UPDATE users SET failed_logins = 0, locked_until = '' WHERE id = ?").bind(user.id),
    users.update(db, user.id, { lastLoginAt: new Date(now).toISOString() }),
    await auditUser(c, user, { action: "auth.login", entity: "user", entityId: user.id, after: { method } }),
  ];
  if (newDevice) statements.push(await auditUser(c, user, { action: "auth.new_device", entity: "user", entityId: user.id }));
  await db.batch(statements);
  if (newDevice) {
    await notifyTeam(c.env, `Cubic OS: new sign-in for ${user.name}`, `${user.name} signed in from a device or network not seen before (${new Date(now).toISOString()}). If this was not them, use "Sign out all other devices" and review the audit log.`);
  }
  const session = await createSession(c.env.SESSION_SECRET as string, user.id, user.tokenVersion, now);
  setCookie(c, SESSION_COOKIE, session.value, { ...cookieOptions(c), maxAge: SESSION_TTL_SECONDS });
  return toMe(user, session.expiresAt);
}

/** Bumps the token version (signing out every other device) and reissues this device's cookie. */
export async function reissueSession(c: Context<AppEnv>, user: UserRow): Promise<void> {
  const updated = users.firstRow(await users.update(c.env.DB, user.id, { tokenVersion: user.tokenVersion + 1, updatedAt: new Date().toISOString() }).run());
  if (!updated) return;
  const session = await createSession(c.env.SESSION_SECRET as string, updated.id, updated.tokenVersion);
  setCookie(c, SESSION_COOKIE, session.value, { ...cookieOptions(c), maxAge: SESSION_TTL_SECONDS });
}
