import { Hono } from "hono";
import { leadCloseRule, phoneDigits, referInput } from "../../shared/accounts";
import { leadPatchInput, manualLeadInput } from "../../shared/crm";
import { type Lead } from "../../shared/os";
import { seesEverything } from "../../shared/team";
import type { AppEnv } from "../env";
import { clients, leads, users, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { allowedAssignee, assertAdmin, assertMayTouch, scopeWhere } from "./access";
import { chooseAssignee } from "./assign";
import { CrmConflictError, withConflicts } from "./conflict";
import { findOpenDuplicate, newLeadDefaults } from "./dedupe";
import { timelineEntry } from "./timeline";

/** The Inbox. Mounted behind requireUser + the "leads" area. */
export const leadRoutes = new Hono<AppEnv>();

leadRoutes.get("/api/admin/submissions", async (c) => {
  const scope = scopeWhere(c.get("user"));
  return c.json(await leads.all(c.env.DB, scope.where, scope.params));
});

/** 409 {code:"duplicate", duplicateOf} when an open lead has the same email or phone, unless force. */
leadRoutes.post(
  "/api/os/leads",
  withConflicts(async (c) => {
    const db = c.env.DB;
    const user = c.get("user");
    const body = await readJson(c);
    const input = manualLeadInput.parse(body);
    const twin = body.force === true ? null : await findOpenDuplicate(db, input);
    if (twin) throw new CrmConflictError(409, { code: "duplicate", duplicateOf: twin.id, message: `${twin.name} already has an open lead (#${twin.id}).` });
    // Admins may route it anywhere (or let auto-assign pick); everyone else keeps what they add.
    const assignedTo = seesEverything(user.role)
      ? input.assignedTo ?? (await chooseAssignee(db)) ?? user.id
      : allowedAssignee(user, input.assignedTo ?? user.id, user.id);
    const stamp = new Date().toISOString();
    const row: Omit<Lead, "id"> = {
      ...input,
      message: input.message || `Added by ${user.name}`,
      status: "New",
      notes: "",
      assignedTo,
      page: "",
      utm: "",
      ...newLeadDefaults(input.phone),
      createdAt: stamp,
      updatedAt: stamp,
    };
    const [inserted] = await db.batch([leads.insert(db, row), ...logActivity(db, "lead", `Lead added by ${user.name}: ${row.name} (${row.source})`)]);
    const lead = leads.firstRow(inserted);
    if (!lead) throw new Error("Lead insert returned no row");
    await timelineEntry(db, "lead", lead.id, "system", `Added by ${user.name} from ${row.source}`, user).run();
    return c.json(lead, 201);
  }),
);

type LeadPatch = ReturnType<typeof leadPatchInput.parse>;
const CONTACT_FIELDS = ["name", "email", "phone", "company", "service", "source"] as const;

/** Timeline lines for what a PATCH changes (status, close reason, contact details). */
function patchEvents(lead: Lead, input: LeadPatch, close: { status: Lead["status"]; closeReason: string; closeNote: string }): string[] {
  const statusLine = close.status !== lead.status ? [`Status: ${lead.status} → ${close.status}`] : [];
  const closeLine = close.status === "Closed" && (close.closeReason !== lead.closeReason || close.status !== lead.status) ? [`Closed: ${close.closeReason}${close.closeNote ? ` — ${close.closeNote}` : ""}`] : [];
  const edited = CONTACT_FIELDS.filter((key) => input[key] !== undefined && input[key] !== lead[key]);
  const editLine = edited.length ? [`Edited ${edited.join(", ")}`] : [];
  return [...statusLine, ...closeLine, ...editLine];
}

async function assigneeLine(db: AppEnv["Bindings"]["DB"], assignedTo: number | null): Promise<string> {
  const owner = assignedTo ? await users.byId(db, assignedTo) : null;
  if (assignedTo && !owner?.active) throw new HttpError(400, "Choose an active team member");
  return owner ? `Assigned to ${owner.name}` : "Unassigned";
}

leadRoutes.patch("/api/admin/submissions/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const lead = await leads.byId(db, id);
  if (!lead) throw new HttpError(404, "Lead not found");
  assertMayTouch(user, lead.assignedTo);

  const input = leadPatchInput.parse(await readJson(c));
  const close = leadCloseRule(lead, input);
  if (!close.ok) throw new HttpError(400, close.message);
  const assignedTo = allowedAssignee(user, input.assignedTo, lead.assignedTo);
  const digits = input.phone !== undefined ? { phoneDigits: phoneDigits(input.phone) } : {};
  const change = { ...input, ...close.fields, ...digits, assignedTo, updatedAt: new Date().toISOString() };
  const events = [...patchEvents(lead, input, close.fields), ...(assignedTo !== lead.assignedTo ? [await assigneeLine(db, assignedTo)] : [])];
  const [updated] = await db.batch([leads.update(db, id, change), ...events.map((text) => timelineEntry(db, "lead", id, "system", text, user))]);
  return c.json(leads.firstRow(updated));
});

leadRoutes.delete("/api/admin/submissions/:id", async (c) => {
  assertAdmin(c.get("user"));
  const db = c.env.DB;
  const id = parseId(c);
  const results = await db.batch([leads.remove(db, id), db.prepare("DELETE FROM timeline WHERE entity = 'lead' AND entity_id = ?").bind(id)]);
  return c.body(null, results[0].meta.changes > 0 ? 204 : 404);
});

/** "Decline and refer": closes the lead as Referred out and notes it on the partner's account. */
leadRoutes.post("/api/os/leads/:id/refer", async (c) => {
  const db = c.env.DB;
  const user: UserRow = c.get("user");
  const id = parseId(c);
  const lead = await leads.byId(db, id);
  if (!lead) throw new HttpError(404, "Lead not found");
  assertMayTouch(user, lead.assignedTo);
  const { partnerClientId, note } = referInput.parse(await readJson(c));
  const partner = await clients.byId(db, partnerClientId);
  if (!partner) throw new HttpError(400, "Choose an existing partner account");
  const partnerName = partner.company || partner.name;
  const said = note ? `: ${note}` : "";
  const [updated] = await db.batch([
    leads.update(db, id, { status: "Closed", closeReason: "Referred out", closeNote: `Referred to ${partnerName}${said}`.slice(0, 400), updatedAt: new Date().toISOString() }),
    timelineEntry(db, "lead", id, "referral_out", `Referred to ${partnerName}${said}`, user),
    timelineEntry(db, "client", partner.id, "referral_out", `Referred lead ${lead.name}${lead.company ? ` (${lead.company})` : ""}${said}`, user),
    ...logActivity(db, "lead", `${lead.name} referred to ${partnerName} by ${user.name}`),
  ]);
  return c.json(leads.firstRow(updated));
});
