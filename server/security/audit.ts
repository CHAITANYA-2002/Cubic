import type { Context } from "hono";
import type { D1PreparedStatement } from "../db/d1";
import type { UserRow } from "../db/tables";
import type { AppEnv } from "../env";
import { ipHash, uaHash } from "./ip";

// The audit log: who did what, when, from where (hashed), with before/after snapshots. Every module
// calls audit() on money, permission and delete actions and adds the statement to its own batch.

/**
 * action: settings.update | billing.update | invoice.status | payment.add | payment.delete | record.delete |
 * team.update | export.download | auth.login | auth.login_failed | auth.totp | portal.rotate | portal.decision
 */
export type AuditInput = { action: string; entity?: string; entityId?: string | number; before?: unknown; after?: unknown };
export type AuditActor = { id: number | null; name: string };

/** "••••1234": enough to recognise an account or reference, never the whole value. */
export const maskTail = (value: string, keep = 4) => (value ? `••••${value.slice(-keep)}` : "");

const MAX_JSON = 20_000;
const MAX_NAME = 120;

/** Snapshot as JSON; "" when absent. Oversized snapshots are replaced by a marker, never cut mid-JSON. */
export function auditJson(value: unknown): string {
  if (value === undefined) return "";
  const text = JSON.stringify(value) ?? "";
  return text.length <= MAX_JSON ? text : JSON.stringify({ truncated: true, length: text.length });
}

const INSERT =
  "INSERT INTO audit_log (at, user_id, user_name, ip_hash, ua, action, entity, entity_id, before_json, after_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

/** Portal, public and system actors (e.g. { id: null, name: "Client portal: Jane" }). */
export async function auditAs(c: Context<AppEnv>, actor: AuditActor, input: AuditInput): Promise<D1PreparedStatement> {
  const [ip, ua] = await Promise.all([ipHash(c), uaHash(c)]);
  return c.env.DB.prepare(INSERT).bind(
    new Date().toISOString(),
    actor.id,
    actor.name.slice(0, MAX_NAME),
    ip,
    ua,
    input.action,
    input.entity ?? "",
    input.entityId === undefined ? "" : String(input.entityId),
    auditJson(input.before),
    auditJson(input.after),
  );
}

/** One audit row for the caller's batch. Uses c.get("user") when signed in, plus IP and UA hashes. */
export async function audit(c: Context<AppEnv>, input: AuditInput): Promise<D1PreparedStatement> {
  const user = c.get("user") as UserRow | undefined;
  return auditAs(c, user ? { id: user.id, name: user.name } : { id: null, name: "Signed-out visitor" }, input);
}
