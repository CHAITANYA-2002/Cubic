import { Hono } from "hono";
import { assignmentInput, can, DEFAULT_AVAILABILITY, profileInput, userCreateInput, userUpdateInput, type Availability } from "../../shared/team";
import type { AppEnv } from "../env";
import { publicUser, users, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { loadDoc, saveDoc } from "../docs";
import { audit } from "../security/audit";
import { hashPassword } from "../security/password";
import { logActivity } from "../os/activity";

const now = () => new Date().toISOString();

/** Team accounts and personal settings. Mounted behind requireUser. */
export const teamRoutes = new Hono<AppEnv>();

const assertTeamAdmin = (user: UserRow) => {
  if (!can(user.role, "team")) throw new HttpError(403, "Only the owner manages team accounts.");
};

/** The fields worth recording when a team account changes. Never the password itself. */
const snapshot = (user: Pick<UserRow, "name" | "email" | "role" | "active">) => ({ name: user.name, email: user.email, role: user.role, active: user.active });

/** Everyone gets names and roles (for assignment pickers); only the owner gets the full rows. */
teamRoutes.get("/api/os/team", async (c) => {
  const rows = await c.env.DB.prepare("SELECT * FROM users ORDER BY role = 'owner' DESC, name").all();
  const all = rows.results.map(users.fromRow);
  if (can(c.get("user").role, "team")) return c.json(all.map(publicUser));
  return c.json(all.filter((row) => row.active).map(({ id, name, role, takesCalls, takesLeads }) => ({ id, name, role, takesCalls, takesLeads })));
});

export type MemberSecurity = { id: number; totpEnabled: boolean; lockedUntil: string; failedLogins: number; lastLoginAt: string };

/** Owner only: 2FA and lockout state per person, for the Team view. */
teamRoutes.get("/api/os/team/security", async (c) => {
  assertTeamAdmin(c.get("user"));
  const { results } = await c.env.DB.prepare("SELECT id, totp_enabled, locked_until, failed_logins, last_login_at FROM users ORDER BY id").all<{
    id: number;
    totp_enabled: number;
    locked_until: string;
    failed_logins: number;
    last_login_at: string;
  }>();
  const rows: MemberSecurity[] = results.map((r) => ({
    id: Number(r.id),
    totpEnabled: Boolean(r.totp_enabled),
    lockedUntil: r.locked_until ?? "",
    failedLogins: Number(r.failed_logins ?? 0),
    lastLoginAt: r.last_login_at ?? "",
  }));
  return c.json(rows);
});

teamRoutes.post("/api/os/team", async (c) => {
  const actor = c.get("user");
  assertTeamAdmin(actor);
  const db = c.env.DB;
  const input = userCreateInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<UserRow, "id"> = {
    name: input.name,
    email: input.email,
    role: input.role,
    passwordHash: await hashPassword(input.password),
    active: true,
    takesCalls: input.takesCalls,
    takesLeads: input.takesLeads,
    availability: DEFAULT_AVAILABILITY,
    tokenVersion: 1,
    lastLoginAt: "",
    createdAt: stamp,
    updatedAt: stamp,
  };
  const [inserted] = await db.batch([
    users.insert(db, row),
    ...logActivity(db, "team", `${actor.name} added ${input.name} (${input.role})`),
    await audit(c, { action: "team.update", entity: "user", after: { ...snapshot({ ...row }), created: true } }),
  ]);
  const created = users.firstRow(inserted);
  if (!created) throw new Error("User insert returned no row");
  return c.json(publicUser(created), 201);
});

teamRoutes.patch("/api/os/team/:id", async (c) => {
  const actor = c.get("user");
  assertTeamAdmin(actor);
  const db = c.env.DB;
  const id = parseId(c);
  const target = await users.byId(db, id);
  if (!target) throw new HttpError(404, "Team member not found");
  const input = userUpdateInput.parse(await readJson(c));
  if (target.role === "owner" && (input.role || input.active === false || input.password)) {
    throw new HttpError(400, "The owner account cannot be demoted, deactivated or given a password here.");
  }
  if (input.role === "owner") throw new HttpError(400, "There is only one owner.");

  const { password, ...rest } = input;
  // A new password or deactivation signs the person out of every device.
  const revoke = Boolean(password) || input.active === false || (input.role !== undefined && input.role !== target.role);
  const change: Partial<UserRow> = {
    ...rest,
    ...(password ? { passwordHash: await hashPassword(password) } : {}),
    ...(revoke ? { tokenVersion: target.tokenVersion + 1 } : {}),
    updatedAt: now(),
  };
  const after = { ...snapshot({ ...target, ...rest }), ...(password ? { passwordChanged: true } : {}) };
  const sensitive = JSON.stringify(snapshot(target)) !== JSON.stringify(snapshot({ ...target, ...rest })) || Boolean(password);
  const statements = [users.update(db, id, change)];
  if (sensitive) statements.push(await audit(c, { action: "team.update", entity: "user", entityId: id, before: snapshot(target), after }));
  const [result] = await db.batch(statements);
  const updated = users.firstRow(result);
  if (!updated) throw new HttpError(404, "Team member not found");
  return c.json(publicUser(updated));
});

/** Owner only: lift a sign-in lockout early. */
teamRoutes.post("/api/os/team/:id/unlock", async (c) => {
  assertTeamAdmin(c.get("user"));
  const id = parseId(c);
  const [result] = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET failed_logins = 0, locked_until = '' WHERE id = ?").bind(id),
    await audit(c, { action: "team.update", entity: "user", entityId: id, after: { unlocked: true } }),
  ]);
  if (result.meta.changes === 0) throw new HttpError(404, "Team member not found");
  return c.json({ ok: true });
});

/** Owner only: turn off someone else's 2FA (lost phone) and sign them out everywhere. */
teamRoutes.post("/api/os/team/:id/reset-2fa", async (c) => {
  const actor = c.get("user");
  assertTeamAdmin(actor);
  const id = parseId(c);
  if (id === actor.id) throw new HttpError(400, "Turn your own 2FA off under My account.");
  const [result] = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET totp_enabled = 0, totp_secret = '', recovery_codes = '[]', token_version = token_version + 1 WHERE id = ?").bind(id),
    await audit(c, { action: "auth.totp", entity: "user", entityId: id, after: { enabled: false, resetBy: actor.name } }),
  ]);
  if (result.meta.changes === 0) throw new HttpError(404, "Team member not found");
  return c.json({ ok: true });
});

/** Your own name, email, working hours and whether you take calls. */
teamRoutes.put("/api/os/me", async (c) => {
  const user = c.get("user");
  const input = profileInput.parse(await readJson(c));
  if (input.email === "" && user.role !== "owner") throw new HttpError(400, "Staff accounts need an email to sign in");
  const change: Partial<UserRow> = { ...input, availability: (input.availability as Availability | undefined) ?? user.availability, updatedAt: now() };
  const statements = [users.update(c.env.DB, user.id, change)];
  if (input.email !== undefined && input.email !== user.email) {
    statements.push(await audit(c, { action: "team.update", entity: "user", entityId: user.id, before: { email: user.email }, after: { email: input.email } }));
  }
  const [result] = await c.env.DB.batch(statements);
  const updated = users.firstRow(result);
  if (!updated) throw new HttpError(404, "Account not found");
  return c.json(publicUser(updated));
});

teamRoutes.get("/api/os/assignment", async (c) => c.json(await loadDoc(c.env.DB, "assignment", assignmentInput)));

teamRoutes.put("/api/os/assignment", async (c) => {
  assertTeamAdmin(c.get("user"));
  const settings = assignmentInput.parse(await readJson(c));
  await saveDoc(c.env.DB, "assignment", settings);
  return c.json(settings);
});
