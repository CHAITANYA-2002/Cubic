import { Hono } from "hono";
import { accountDomain } from "../../shared/accounts";
import { clientInput, type Client, type ClientInput } from "../../shared/os";
import { can } from "../../shared/team";
import type { AppEnv } from "../env";
import { clients, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { allowedAssignee, assertMayTouch } from "../crm/access";
import { audit } from "../security/audit";
import { logActivity } from "./activity";
import { newPortalToken, now, required } from "./records";
import { clientRefByToken, contactInsert, newAccountRow } from "../crm/account-store";

/** Accounts (the clients table). Guarded by the clients area. */
export const clientRoutes = new Hono<AppEnv>();

/** The assignee the body asks for, or undefined when it leaves the current one alone. */
const requestedAssignee = (body: Record<string, unknown>, parsed: ClientInput, current: number | null) =>
  "assignedTo" in body && parsed.assignedTo !== current ? parsed.assignedTo : undefined;

/**
 * Outbound Targets and outreach status belong to the leads area (Outreach). Without it a role may not
 * create, edit or promote a Target, nor change an account's outreach status. Sales and delivery may only
 * touch Targets that are theirs or unassigned, the same rule /api/os/targets applies.
 */
function assertTargetAccess(user: UserRow, next: ClientInput, previous: Client | null): void {
  const touchesTarget = next.stage === "Target" || previous?.stage === "Target";
  const outreachChanged = next.outreachStatus !== (previous?.outreachStatus ?? "");
  if ((touchesTarget || outreachChanged) && !can(user.role, "leads")) throw new HttpError(403, "Outreach targets are managed from the Outreach tab.");
  if (previous?.stage === "Target") assertMayTouch(user, previous.assignedTo);
}

clientRoutes.post("/api/os/clients", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const body = await readJson(c);
  const parsed = clientInput.parse(body);
  const input = { ...parsed, assignedTo: allowedAssignee(user, requestedAssignee(body, parsed, null), null) };
  assertTargetAccess(user, input, null);
  const stamp = now();
  const row = newAccountRow(input, stamp);
  // The person on the account becomes its first (primary, billing) contact, as in the 0005 backfill.
  const [inserted] = await db.batch([
    clients.insert(db, row),
    contactInsert(db, clientRefByToken(row.portalToken), { name: row.name, email: row.email, phone: row.phone }, stamp, true),
    ...logActivity(db, "client", `${row.stage} added: ${row.company || row.name}`),
  ]);
  return c.json(clients.firstRow(inserted), 201);
});

clientRoutes.patch("/api/os/clients/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const user = c.get("user");
  const found = required(await clients.byId(db, id), "Account not found");
  const body = await readJson(c);
  const parsed = clientInput.parse({ ...found, ...body });
  const input = { ...parsed, assignedTo: allowedAssignee(user, requestedAssignee(body, parsed, found.assignedTo), found.assignedTo) };
  assertTargetAccess(user, input, found);
  // The portal token is never taken from the body; only rotate-portal changes it.
  const domain = input.domain || accountDomain(input);
  const updated = await clients.update(db, id, { ...input, domain, updatedAt: now() }).run();
  return c.json(required(clients.firstRow(updated)));
});

clientRoutes.post("/api/os/clients/:id/rotate-portal", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  required(await clients.byId(db, id), "Account not found");
  const [updated] = await db.batch([
    clients.update(db, id, { portalToken: newPortalToken(), updatedAt: now() }),
    // Never log the token itself: only that it was rotated.
    await audit(c, { action: "portal.rotate", entity: "client", entityId: id }),
  ]);
  return c.json(required(clients.firstRow(updated)));
});
