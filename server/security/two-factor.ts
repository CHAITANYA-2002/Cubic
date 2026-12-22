import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { HttpError, readJson } from "../http";
import { audit } from "./audit";
import { requireUser } from "./guard";
import { clear, hit, isLimited, LIMITS } from "./rate-limit";
import { loadSecurity, reissueSession, type Security } from "./signin";
import { consumeRecoveryCode, decryptSecret, encryptSecret, hashRecoveryCode, newRecoveryCodes, newTotpSecret, otpauthUrl, parseHashes, verifyTotp } from "./totp";

// My account → two-factor sign-in, "sign out all other devices" and sign-in history. Mounted
// inside authRoutes; every route here needs a signed-in user.

export const secondFactorInput = z.object({
  code: z.string().trim().max(12).optional().default(""),
  recoveryCode: z.string().trim().max(40).optional().default(""),
});
export type SecondFactor = z.infer<typeof secondFactorInput>;

export type SecondFactorResult = { ok: boolean; method: "totp" | "recovery"; remaining: string[] };

/** Checks a TOTP code, or else a recovery code (which is then spent). */
export async function checkSecondFactor(sessionSecret: string, security: Security, input: SecondFactor): Promise<SecondFactorResult> {
  const hashes = parseHashes(security.recoveryCodes);
  if (input.code) {
    const secret = await decryptSecret(sessionSecret, security.totpSecret);
    return { ok: Boolean(secret) && (await verifyTotp(secret ?? "", input.code)), method: "totp", remaining: hashes };
  }
  if (input.recoveryCode) {
    const used = await consumeRecoveryCode(hashes, input.recoveryCode);
    return { ok: used.ok, method: "recovery", remaining: used.remaining };
  }
  return { ok: false, method: "totp", remaining: hashes };
}

export const accountSecurityRoutes = new Hono<AppEnv>();

const secretOf = (c: Context<AppEnv>) => {
  if ((c.env.SESSION_SECRET?.length ?? 0) < 32) throw new HttpError(503, "Sign-in is not configured on this server.");
  return c.env.SESSION_SECRET as string;
};

async function securityOf(c: Context<AppEnv>): Promise<Security> {
  const security = await loadSecurity(c.env.DB, c.get("user").id);
  if (!security) throw new HttpError(404, "Account not found");
  return security;
}

/** A verified second factor or a 400; failures count against the per-user TOTP rate limit. */
async function requireSecondFactor(c: Context<AppEnv>, security: Security, input: SecondFactor): Promise<SecondFactorResult> {
  const db = c.env.DB;
  const limit = LIMITS.totp(c.get("user").id);
  if (await isLimited(db, limit)) throw new HttpError(429, "Too many codes tried. Wait 15 minutes.");
  const result = await checkSecondFactor(secretOf(c), security, input);
  if (!result.ok) {
    await hit(db, limit);
    throw new HttpError(400, "That code is not right. Check the time on your phone and try again.");
  }
  await clear(db, limit.key);
  return result;
}

accountSecurityRoutes.get("/api/admin/totp", requireUser, async (c) => {
  const security = await securityOf(c);
  return c.json({ enabled: security.totpEnabled, pending: !security.totpEnabled && security.totpSecret !== "", recoveryCodesLeft: parseHashes(security.recoveryCodes).length });
});

/** Starts enrolment: a new secret, stored encrypted and not yet active. */
accountSecurityRoutes.post("/api/admin/totp/setup", requireUser, async (c) => {
  const user = c.get("user");
  const security = await securityOf(c);
  if (security.totpEnabled) throw new HttpError(409, "Two-factor sign-in is already on. Turn it off first to enrol a new phone.");
  const secret = newTotpSecret();
  await c.env.DB.prepare("UPDATE users SET totp_secret = ? WHERE id = ?").bind(await encryptSecret(secretOf(c), secret), user.id).run();
  return c.json({ secret, otpauthUrl: otpauthUrl(secret, user.email || user.name) });
});

const codeInput = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });

/** Confirms enrolment with a first code and returns ten recovery codes, shown only this once. */
accountSecurityRoutes.post("/api/admin/totp/enable", requireUser, async (c) => {
  const user = c.get("user");
  const { code } = codeInput.parse(await readJson(c));
  const security = await securityOf(c);
  if (security.totpEnabled) throw new HttpError(409, "Two-factor sign-in is already on.");
  if (!security.totpSecret) throw new HttpError(400, "Start the setup first.");
  await requireSecondFactor(c, security, { code, recoveryCode: "" });
  const codes = newRecoveryCodes();
  const hashes = await Promise.all(codes.map(hashRecoveryCode));
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET totp_enabled = 1, recovery_codes = ? WHERE id = ?").bind(JSON.stringify(hashes), user.id),
    await audit(c, { action: "auth.totp", entity: "user", entityId: user.id, after: { enabled: true } }),
  ]);
  return c.json({ recoveryCodes: codes });
});

accountSecurityRoutes.post("/api/admin/totp/disable", requireUser, async (c) => {
  const user = c.get("user");
  const input = secondFactorInput.parse(await readJson(c));
  const security = await securityOf(c);
  if (!security.totpEnabled) {
    await c.env.DB.prepare("UPDATE users SET totp_secret = '' WHERE id = ?").bind(user.id).run();
    return c.json({ ok: true });
  }
  await requireSecondFactor(c, security, input);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET totp_enabled = 0, totp_secret = '', recovery_codes = '[]' WHERE id = ?").bind(user.id),
    await audit(c, { action: "auth.totp", entity: "user", entityId: user.id, after: { enabled: false } }),
  ]);
  return c.json({ ok: true });
});

/** Replaces all recovery codes (the old ones stop working). Needs a current code. */
accountSecurityRoutes.post("/api/admin/totp/recovery-codes", requireUser, async (c) => {
  const user = c.get("user");
  const { code } = codeInput.parse(await readJson(c));
  const security = await securityOf(c);
  if (!security.totpEnabled) throw new HttpError(400, "Two-factor sign-in is off.");
  await requireSecondFactor(c, security, { code, recoveryCode: "" });
  const codes = newRecoveryCodes();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET recovery_codes = ? WHERE id = ?").bind(JSON.stringify(await Promise.all(codes.map(hashRecoveryCode))), user.id),
    await audit(c, { action: "auth.totp", entity: "user", entityId: user.id, after: { recoveryCodes: "regenerated" } }),
  ]);
  return c.json({ recoveryCodes: codes });
});

/** Signs out every other device by bumping your own token version (the owner included). */
accountSecurityRoutes.post("/api/admin/sessions/revoke-others", requireUser, async (c) => {
  const user = c.get("user");
  await (await audit(c, { action: "auth.revoke_sessions", entity: "user", entityId: user.id })).run();
  await reissueSession(c, user);
  return c.json({ ok: true });
});

const SIGN_IN_ACTIONS = ["auth.login", "auth.login_failed", "auth.lockout", "auth.new_device", "auth.totp", "auth.revoke_sessions"];

export type SignInEvent = { id: number; at: string; action: string; device: string; detail: string };

const detailOf = (json: string): string => {
  try {
    const value = JSON.parse(json || "{}") as Record<string, unknown>;
    return Object.entries(value)
      .filter(([key]) => key !== "email")
      .map(([key, v]) => `${key}: ${String(v)}`)
      .join(", ");
  } catch {
    return "";
  }
};

/** Your own sign-in history; the owner may read anyone's with ?userId=. */
accountSecurityRoutes.get("/api/admin/logins", requireUser, async (c) => {
  const user = c.get("user");
  const requested = Number(c.req.query("userId") || user.id);
  if (!Number.isInteger(requested) || requested < 1) throw new HttpError(400, "Invalid userId");
  if (requested !== user.id && user.role !== "owner") throw new HttpError(403, "Only the owner can see other people's sign-ins.");
  const placeholders = SIGN_IN_ACTIONS.map(() => "?").join(", ");
  const { results } = await c.env.DB.prepare(`SELECT id, at, action, ip_hash, ua, after_json FROM audit_log WHERE user_id = ? AND action IN (${placeholders}) ORDER BY id DESC LIMIT 50`)
    .bind(requested, ...SIGN_IN_ACTIONS)
    .all<{ id: number; at: string; action: string; ip_hash: string; ua: string; after_json: string }>();
  const events: SignInEvent[] = results.map((row) => ({
    id: Number(row.id),
    at: row.at,
    action: row.action,
    device: `${(row.ip_hash || "").slice(0, 6)}·${(row.ua || "").slice(0, 6)}`,
    detail: detailOf(row.after_json),
  }));
  return c.json(events);
});
