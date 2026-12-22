import { Hono } from "hono";
import { mergeInput, mergeLeadFields, phoneDigits } from "../../shared/accounts";
import type { Lead } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { leads } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { audit } from "../security/audit";
import { assertMayTouch } from "./access";
import { timelineEntry } from "./timeline";

/** POST /api/os/leads/:id/merge: lead :id is folded into `intoId` (leads area). */
export const mergeRoutes = new Hono<AppEnv>();

/** Re-points everything that hangs off the merged lead at the surviving one. */
function moveLinks(db: D1Database, from: number, into: number, stamp: string): D1PreparedStatement[] {
  return [
    db.prepare("UPDATE timeline SET entity_id = ?1 WHERE entity = 'lead' AND entity_id = ?2").bind(into, from),
    db.prepare("UPDATE tasks SET entity_id = ?1 WHERE entity = 'lead' AND entity_id = ?2").bind(into, from),
    db.prepare("UPDATE bookings SET lead_id = ?1 WHERE lead_id = ?2").bind(into, from),
    db.prepare("UPDATE chats SET lead_id = ?1 WHERE lead_id = ?2").bind(into, from),
    db.prepare("UPDATE deals SET lead_id = ?1 WHERE lead_id = ?2").bind(into, from),
    // A live run the survivor already has would break the unique live index, so stop that one first.
    db
      .prepare(
        `UPDATE sequence_runs SET stopped_at = ?3, stop_reason = 'Merged into lead #' || ?1
          WHERE entity = 'lead' AND entity_id = ?2 AND stopped_at = ''
            AND sequence_key IN (SELECT sequence_key FROM sequence_runs WHERE entity = 'lead' AND entity_id = ?1 AND stopped_at = '')`,
      )
      .bind(into, from, stamp),
    db.prepare("UPDATE sequence_runs SET entity_id = ?1 WHERE entity = 'lead' AND entity_id = ?2").bind(into, from),
  ];
}

const who = (lead: Lead) => [lead.name, lead.email || lead.phone].filter(Boolean).join(", ");

mergeRoutes.post("/api/os/leads/:id/merge", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const fromId = parseId(c);
  const { intoId } = mergeInput.parse(await readJson(c));
  if (intoId === fromId) throw new HttpError(400, "Pick a different lead to merge into.");
  const [from, into] = await Promise.all([leads.byId(db, fromId), leads.byId(db, intoId)]);
  if (!from || !into) throw new HttpError(404, "Lead not found");
  assertMayTouch(user, from.assignedTo);
  assertMayTouch(user, into.assignedTo);
  if (from.duplicateOf) throw new HttpError(409, `This lead was already merged into #${from.duplicateOf}.`);

  const stamp = new Date().toISOString();
  const fill = mergeLeadFields(into, from);
  const filled = fill.phone ? { ...fill, phoneDigits: phoneDigits(fill.phone) } : fill;
  const moves = moveLinks(db, fromId, intoId, stamp);
  const results = await db.batch([
    ...moves,
    leads.update(db, intoId, { ...filled, updatedAt: stamp }),
    leads.update(db, fromId, { status: "Closed", closeReason: "Duplicate", closeNote: `Merged into #${intoId}`, duplicateOf: intoId, updatedAt: stamp }),
    timelineEntry(db, "lead", intoId, "system", `Merged lead #${fromId} (${who(from)}) into this one`, user),
    timelineEntry(db, "lead", fromId, "system", `Merged into lead #${intoId} (${who(into)})`, user),
    ...logActivity(db, "lead", `Leads merged by ${user.name}: #${fromId} → #${intoId}`),
    await audit(c, { action: "lead.merge", entity: "lead", entityId: fromId, before: { from, into }, after: { intoId, filled: Object.keys(filled) } }),
  ]);
  // The survivor's update comes straight after the moves.
  return c.json(leads.firstRow(results[moves.length]));
});
