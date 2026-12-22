import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { changePasswordInput, loginInput } from "../../shared/team";
import type { AppEnv } from "../env";
import { users, type UserRow } from "../db/tables";
import { clientIp, HttpError, readJson } from "../http";
import { audit } from "../security/audit";
import { safeEqual } from "../security/crypto";
import { requireUser } from "../security/guard";
import { hashPassword, verifyPassword } from "../security/password";
import { clear, hit, isLimited, LIMITS, prune } from "../security/rate-limit";
import { createChallenge, createSession, ownerLoginConfigured, SESSION_COOKIE, SESSION_TTL_SECONDS, sessionsConfigured, verifyChallenge, verifySession } from "../security/session";
import { completeSignIn, cookieOptions, isLocked, loadSecurity, LOCK_MINUTES, recordFailure, recordUnknownFailure, toMe } from "../security/signin";
import { accountSecurityRoutes, checkSecondFactor, secondFactorInput } from "../security/two-factor";
import { ensureOwner } from "../team/owner";

export { requireArea, requireUser } from "../security/guard";
export { toMe } from "../security/signin";

const DUMMY_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const LOCKED_MESSAGE = `This account is locked after too many failed attempts. Try again in ${LOCK_MINUTES} minutes.`;

/** The account an attempt is aimed at: by email, or the owner when the email is blank. */
async function targetAccount(c: Context<AppEnv>, email: string): Promise<UserRow | null> {
  const sql = email ? "SELECT * FROM users WHERE email = ? AND active = 1" : "SELECT * FROM users WHERE role = 'owner' AND active = 1";
  return users.firstRow(await c.env.DB.prepare(sql).bind(...(email ? [email] : [])).all());
}

/** Owner signs in with ADMIN_PASSWORD (email blank or the owner's email); everyone else with email + password. */
async function passwordMatches(c: Context<AppEnv>, account: UserRow | null, email: string, password: string): Promise<UserRow | null> {
  const ownerAttempt = account ? account.role === "owner" : !email;
  if (ownerAttempt) {
    const ok = ownerLoginConfigured(c.env) && (await safeEqual(password, c.env.ADMIN_PASSWORD));
    return ok ? (account ?? (await ensureOwner(c.env.DB))) : null;
  }
  // Still derive a hash when the user is unknown so timing does not reveal which emails exist.
  const ok = await verifyPassword(password, account?.passwordHash || DUMMY_HASH);
  return ok && account ? account : null;
}

export const authRoutes = new Hono<AppEnv>();

authRoutes.route("/", accountSecurityRoutes);

/** Step one. With 2FA on, returns a five-minute challenge instead of a session. */
authRoutes.post("/api/admin/login", async (c) => {
  c.header("Cache-Control", "no-store");
  if (!sessionsConfigured(c.env)) throw new HttpError(503, "Admin login is not configured on this server.");

  const db = c.env.DB;
  const now = Date.now();
  const limit = LIMITS.login(clientIp(c));
  if (await isLimited(db, limit, now)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");

  const parsed = loginInput.safeParse(await readJson(c));
  const email = parsed.success ? parsed.data.email : "";
  const account = parsed.success ? await targetAccount(c, email) : null;
  if (account && isLocked(await loadSecurity(db, account.id), now)) {
    await hit(db, limit, now);
    throw new HttpError(429, LOCKED_MESSAGE);
  }
  const user = parsed.success ? await passwordMatches(c, account, email, parsed.data.password) : null;
  if (!user) {
    await hit(db, limit, now);
    if (account) await recordFailure(c, account, "password");
    else if (parsed.success) await recordUnknownFailure(c, email);
    throw new HttpError(401, "Incorrect email or password");
  }

  await Promise.all([clear(db, limit.key), prune(db, now)]);
  const security = await loadSecurity(db, user.id);
  if (security?.totpEnabled) return c.json({ needsTotp: true, challenge: await createChallenge(c.env.SESSION_SECRET, user.id, user.tokenVersion, now) });
  return c.json(await completeSignIn(c, user, "password"));
});

const totpLoginInput = secondFactorInput.extend({ challenge: z.string().max(300) });

/** Step two: the authenticator code, or a single-use recovery code. */
authRoutes.post("/api/admin/login/totp", async (c) => {
  c.header("Cache-Control", "no-store");
  if (!sessionsConfigured(c.env)) throw new HttpError(503, "Admin login is not configured on this server.");
  const db = c.env.DB;
  const input = totpLoginInput.parse(await readJson(c));
  const claims = await verifyChallenge(c.env.SESSION_SECRET, input.challenge);
  if (!claims) throw new HttpError(401, "That sign-in expired. Enter your password again.");

  const limit = LIMITS.totp(claims.userId);
  if (await isLimited(db, limit)) throw new HttpError(429, "Too many codes tried. Wait 15 minutes, then sign in again.");
  const user = await users.byId(db, claims.userId);
  if (!user || !user.active || user.tokenVersion !== claims.version) throw new HttpError(401, "That sign-in expired. Enter your password again.");
  const security = await loadSecurity(db, user.id);
  if (!security?.totpEnabled) throw new HttpError(401, "That sign-in expired. Enter your password again.");
  if (isLocked(security)) throw new HttpError(429, LOCKED_MESSAGE);

  const result = await checkSecondFactor(c.env.SESSION_SECRET, security, input);
  if (!result.ok) {
    await hit(db, limit);
    await recordFailure(c, user, input.recoveryCode ? "recovery code" : "totp");
    throw new HttpError(401, "That code is not right. Check the time on your phone and try again.");
  }
  if (result.method === "recovery") await db.prepare("UPDATE users SET recovery_codes = ? WHERE id = ?").bind(JSON.stringify(result.remaining), user.id).run();
  await clear(db, limit.key);
  return c.json(await completeSignIn(c, user, result.method));
});

authRoutes.post("/api/admin/logout", (c) => {
  deleteCookie(c, SESSION_COOKIE, cookieOptions(c));
  return c.body(null, 204);
});

authRoutes.get("/api/admin/session", requireUser, async (c) => {
  const claims = await verifySession(c.env.SESSION_SECRET, getCookie(c, SESSION_COOKIE));
  return c.json(toMe(c.get("user"), claims?.expiresAt ?? 0));
});

/** Change your own password. The owner's ADMIN_PASSWORD lives in Cloudflare and is changed there. */
authRoutes.post("/api/admin/password", requireUser, async (c) => {
  const user = c.get("user");
  if (user.role === "owner") throw new HttpError(400, "The owner password is ADMIN_PASSWORD. Change it with npm run admin:password.");
  const input = changePasswordInput.parse(await readJson(c));
  if (!(await verifyPassword(input.current, user.passwordHash))) throw new HttpError(400, "Your current password is wrong");
  const next = await hashPassword(input.next);
  const [result] = await c.env.DB.batch([
    users.update(c.env.DB, user.id, { passwordHash: next, tokenVersion: user.tokenVersion + 1, updatedAt: new Date().toISOString() }),
    await audit(c, { action: "team.update", entity: "user", entityId: user.id, after: { passwordChanged: true } }),
  ]);
  const updated = users.firstRow(result);
  if (!updated) throw new HttpError(404, "Account not found");
  const session = await createSession(c.env.SESSION_SECRET as string, updated.id, updated.tokenVersion);
  setCookie(c, SESSION_COOKIE, session.value, { ...cookieOptions(c), maxAge: SESSION_TTL_SECONDS });
  return c.json({ ok: true });
});
