import { Hono } from "hono";
import { dealInput, type Client } from "../../shared/os";
import {
  domainOf,
  istToday,
  targetInput,
  targetPatchInput,
  weeklyCounters,
  weekStartIso,
  type TargetContact,
  type TargetPatch,
  type TargetRow,
} from "../../shared/outreach";
import { seesEverything } from "../../shared/team";
import type { AppEnv } from "../env";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { raw } from "../db/sql";
import { clients, deals, timeline, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { allowedAssignee, assertMayTouch, scopeWhere } from "../crm/access";
import { timelineEntry } from "../crm/timeline";
import { logActivity } from "../os/activity";
import { buildDeal, newPortalToken, now } from "../os/records";
import { listRuns, stopLiveRuns } from "./sequences";

/** Outbound targets: accounts at stage Target with their buyer contact. Guarded by the leads area. */
export const targetRoutes = new Hono<AppEnv>();

type Row = Record<string, unknown>;
const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

const TARGET_SQL = `SELECT c.*, v.last_touch_at,
  ct.id AS ct_id, ct.name AS ct_name, ct.role AS ct_role, ct.email AS ct_email, ct.phone AS ct_phone, ct.linkedin AS ct_linkedin
FROM clients c
LEFT JOIN v_account_last_touch v ON v.client_id = c.id
LEFT JOIN contacts ct ON ct.id = (SELECT x.id FROM contacts x WHERE x.client_id = c.id ORDER BY x.is_primary DESC, x.id LIMIT 1)
WHERE c.stage = 'Target'`;

const contactOf = (row: Row): TargetContact | null =>
  row.ct_id === null || row.ct_id === undefined
    ? null
    : { id: Number(row.ct_id), name: str(row.ct_name), role: str(row.ct_role), email: str(row.ct_email), phone: str(row.ct_phone), linkedin: str(row.ct_linkedin) };

function toTarget(row: Row): Omit<TargetRow, "run"> {
  const c = clients.fromRow(row);
  return {
    id: c.id, name: c.name, company: c.company, website: c.website, domain: c.domain, industry: c.industry, size: c.size,
    address: c.address, country: c.country, observedTrigger: c.observedTrigger, warmth: c.warmth, wedgeService: c.wedgeService,
    researchedOn: c.researchedOn, outreachStatus: c.outreachStatus, notes: c.notes, assignedTo: c.assignedTo, createdAt: c.createdAt,
    contact: contactOf(row), lastTouchAt: str(row.last_touch_at),
  };
}

async function loadTargets(db: D1Database, user: UserRow, id?: number): Promise<TargetRow[]> {
  const scope = scopeWhere(user, "c.assigned_to");
  const where = [scope.where, id ? "c.id = ?" : ""].filter(Boolean).map((part) => ` AND ${part}`).join("");
  const { results } = await db.prepare(`${TARGET_SQL}${where} ORDER BY c.id DESC`).bind(...scope.params, ...(id ? [id] : [])).all<Row>();
  const runs = await listRuns(db, "r.entity = 'client' AND r.stopped_at = ''", [], 1000);
  const runOf = new Map(runs.map((run) => [run.entityId, run]));
  return (results ?? []).map((row) => ({ ...toTarget(row), run: runOf.get(Number(row.id)) ?? null }));
}

async function counters(db: D1Database) {
  const today = istToday();
  const [accounts, touches] = await Promise.all([
    db.prepare("SELECT stage, outreach_status, researched_on, created_at FROM clients WHERE stage = 'Target' OR outreach_status <> ''").all<Row>(),
    db
      .prepare(
        `SELECT t.entity_id AS client_id, t.at FROM timeline t JOIN clients c ON c.id = t.entity_id
         WHERE t.entity = 'client' AND t.kind IN ('email', 'whatsapp', 'call', 'meeting') AND t.at >= ? AND (c.stage = 'Target' OR c.outreach_status <> '')`,
      )
      .bind(weekStartIso(today))
      .all<Row>(),
  ]);
  return weeklyCounters(
    (accounts.results ?? []).map((a) => ({ stage: str(a.stage), outreachStatus: str(a.outreach_status), researchedOn: str(a.researched_on), createdAt: str(a.created_at) })),
    (touches.results ?? []).map((t) => ({ clientId: Number(t.client_id), at: str(t.at) })),
    today,
  );
}

targetRoutes.get("/api/os/targets", async (c) => {
  const db = c.env.DB;
  const [targets, weekly] = await Promise.all([loadTargets(db, c.get("user")), counters(db)]);
  return c.json({ targets, counters: weekly });
});

/** An existing account with the same domain, company name or contact email. */
async function findDuplicate(db: D1Database, company: string, domain: string, email: string): Promise<{ id: number; name: string; stage: string } | null> {
  const row = await db
    .prepare(
      `SELECT id, name, stage FROM clients WHERE (?1 <> '' AND domain = ?1) OR lower(company) = lower(?2) OR lower(name) = lower(?2)
         OR (?3 <> '' AND id IN (SELECT client_id FROM contacts WHERE lower(email) = ?3)) ORDER BY id LIMIT 1`,
    )
    .bind(domain, company, email)
    .first<Row>();
  return row ? { id: Number(row.id), name: str(row.name), stage: str(row.stage) } : null;
}

type NewTarget = ReturnType<typeof targetInput.parse>;

/** Client row plus primary buyer contact; the contact finds its account through the new portal token. */
export function targetStatements(db: D1Database, input: Omit<NewTarget, "force">, assignedTo: number | null, source = "Outbound"): D1PreparedStatement[] {
  const stamp = now();
  const portalToken = newPortalToken();
  const row: Omit<Client, "id"> = {
    name: input.company, company: input.company, email: input.email, phone: input.phone, gstin: "", address: input.city, notes: input.notes,
    stage: "Target", website: input.website, domain: domainOf(input.website, input.email), country: input.country, stateCode: "",
    industry: input.industry, size: input.size, source, referredByClientId: null, currency: "INR", assignedTo,
    outreachStatus: input.outreachStatus, observedTrigger: input.observedTrigger, warmth: input.warmth, wedgeService: input.wedgeService,
    researchedOn: input.researchedOn || istToday(), partnerTerms: "", portalToken, createdAt: stamp, updatedAt: stamp,
  };
  const hasContact = Boolean(input.buyerName || input.email || input.phone || input.linkedin);
  const contact = db
    .prepare(
      `INSERT INTO contacts (client_id, name, role, email, phone, linkedin, is_primary, is_billing, is_decision_maker, notes, created_at, updated_at)
       VALUES ((SELECT id FROM clients WHERE portal_token = ?), ?, ?, ?, ?, ?, 1, 0, 1, '', ?, ?)`,
    )
    .bind(portalToken, input.buyerName || input.company, input.buyerRole, input.email, input.phone, input.linkedin, stamp, stamp);
  return [clients.insert(db, row), ...(hasContact ? [contact] : [])];
}

targetRoutes.post("/api/os/targets", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const { force, ...input } = targetInput.parse(await readJson(c));
  const duplicate = force ? null : await findDuplicate(db, input.company, domainOf(input.website, input.email), input.email);
  if (duplicate) return c.json({ message: `${duplicate.name} is already an account (${duplicate.stage}). Save anyway to add it again.`, code: "duplicate", duplicateOf: duplicate }, 409);
  const assignedTo = seesEverything(user.role) ? input.assignedTo ?? user.id : allowedAssignee(user, input.assignedTo ?? user.id, user.id);
  const [inserted] = await db.batch([...targetStatements(db, input, assignedTo), ...logActivity(db, "client", `Target added by ${user.name}: ${input.company}`)]);
  const created = clients.firstRow(inserted);
  const [target] = created ? await loadTargets(db, user, created.id) : [];
  return c.json(target ?? null, 201);
});

async function requireTarget(db: D1Database, user: UserRow, id: number): Promise<Client> {
  const client = await clients.byId(db, id);
  if (!client || client.stage !== "Target") throw new HttpError(404, "Target not found");
  assertMayTouch(user, client.assignedTo);
  return client;
}

/** Updates (or creates) the primary contact from the buyer fields that were sent. */
async function contactStatements(db: D1Database, client: Client, patch: TargetPatch): Promise<D1PreparedStatement[]> {
  const fields: Array<[string, string | undefined]> = [["name", patch.buyerName], ["role", patch.buyerRole], ["email", patch.email], ["phone", patch.phone], ["linkedin", patch.linkedin]];
  const present = fields.filter(([, value]) => value !== undefined) as Array<[string, string]>;
  if (present.length === 0) return [];
  const stamp = now();
  const primary = await db.prepare("SELECT id FROM contacts WHERE client_id = ? ORDER BY is_primary DESC, id LIMIT 1").bind(client.id).first<{ id: number }>();
  if (primary) {
    const sets = present.map(([column]) => `${column} = ?`).join(", ");
    return [db.prepare(`UPDATE contacts SET ${sets}, updated_at = ? WHERE id = ?`).bind(...present.map(([, value]) => value), stamp, primary.id)];
  }
  const value = (key: string) => present.find(([column]) => column === key)?.[1] ?? "";
  return [
    db
      .prepare("INSERT INTO contacts (client_id, name, role, email, phone, linkedin, is_primary, is_billing, is_decision_maker, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, 0, 1, '', ?, ?)")
      .bind(client.id, value("name") || client.company || client.name, value("role"), value("email"), value("phone"), value("linkedin"), stamp, stamp),
  ];
}

/** Timeline and sequence effects of a status change: a reply or a disqualification stops the cold run. */
async function statusStatements(db: D1Database, client: Client, status: string, user: UserRow): Promise<D1PreparedStatement[]> {
  if (status === client.outreachStatus) return [];
  const entry = status === "Replied" ? timelineEntry(db, "client", client.id, "note", "Replied to outreach", user) : timelineEntry(db, "client", client.id, "system", `Outreach: ${client.outreachStatus || "—"} → ${status || "—"}`, user);
  const stops = status === "Replied" || status === "Disqualified" ? await stopLiveRuns(db, "cold-3-touch", "client", client.id, status, user) : [];
  return [entry, ...stops];
}

targetRoutes.patch("/api/os/targets/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const client = await requireTarget(db, user, parseId(c));
  const body = await readJson(c);
  const patch = targetPatchInput.parse(body);
  const assignedTo = allowedAssignee(user, "assignedTo" in body ? patch.assignedTo ?? null : undefined, client.assignedTo);
  const website = patch.website ?? client.website;
  const email = patch.email ?? client.email;
  const update: Partial<Client> = {
    ...(patch.company !== undefined ? { company: patch.company, name: patch.company } : {}),
    website, email, domain: domainOf(website, email) || client.domain,
    phone: patch.phone, industry: patch.industry, size: patch.size, address: patch.city, country: patch.country,
    observedTrigger: patch.observedTrigger, warmth: patch.warmth, wedgeService: patch.wedgeService, researchedOn: patch.researchedOn,
    outreachStatus: patch.outreachStatus, notes: patch.notes, assignedTo, updatedAt: now(),
  };
  const status = patch.outreachStatus === undefined ? [] : await statusStatements(db, client, patch.outreachStatus, user);
  await db.batch([clients.update(db, client.id, update), ...(await contactStatements(db, client, patch)), ...status]);
  const [target] = await loadTargets(db, user, client.id);
  return c.json(target ?? null);
});

/** Target → Prospect: stops the cold run and opens a Qualified deal the same way POST /api/os/deals does. */
targetRoutes.post("/api/os/targets/:id/promote", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const client = await requireTarget(db, user, parseId(c));
  const contact = await db.prepare("SELECT id, name, email, phone FROM contacts WHERE client_id = ? ORDER BY is_primary DESC, id LIMIT 1").bind(client.id).first<Row>();
  const stamp = now();
  const input = dealInput.parse({
    title: `${client.company || client.name} — ${client.wedgeService || "Outbound"}`,
    company: client.company || client.name,
    contactName: str(contact?.name),
    email: str(contact?.email) || client.email,
    phone: str(contact?.phone) || client.phone,
    source: "Outbound",
    service: client.wedgeService,
    stage: "Qualified",
    nextAction: "Book a discovery call",
    nextActionDate: istToday(),
    clientId: client.id,
    contactId: contact ? Number(contact.id) : null,
    assignedTo: client.assignedTo ?? user.id,
    notes: client.observedTrigger ? `Observed trigger: ${client.observedTrigger}` : "",
  });
  const deal = { ...buildDeal(input), stageChangedAt: stamp };
  const dealId = raw("SELECT MAX(id) FROM deals WHERE client_id = ?", [client.id]);
  const results = await db.batch([
    deals.insert(db, deal),
    db.prepare("INSERT INTO deal_stage_history (deal_id, from_stage, to_stage, at, user_id) VALUES (last_insert_rowid(), '', 'Qualified', ?, ?)").bind(stamp, user.id),
    clients.update(db, client.id, { stage: "Prospect", updatedAt: stamp }),
    ...(await stopLiveRuns(db, "cold-3-touch", "client", client.id, "Promoted to a deal", user)),
    timelineEntry(db, "client", client.id, "system", "Promoted from target to prospect; deal opened", user),
    timeline.insert(db, { entity: "deal", entityId: dealId, kind: "system", text: "Opened from an outbound target", userId: user.id, userName: user.name, at: stamp }),
    ...logActivity(db, "deal", `Target promoted by ${user.name}: ${deal.title}`),
  ]);
  return c.json({ deal: deals.firstRow(results[0]), clientId: client.id }, 201);
});
