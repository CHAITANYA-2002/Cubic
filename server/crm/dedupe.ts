import { duplicateKeys, phoneDigits } from "../../shared/accounts";
import { LEAD_DEFAULTS, type Lead } from "../../shared/os";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { leads } from "../db/tables";
import { logActivity } from "../os/activity";
import { timelineEntry } from "./timeline";

// Duplicate detection on every lead insert (C3). A match is the same lower-cased email, or the same
// last 10 phone digits, against leads that are not Closed.

type Probe = { email: string; phone: string };

/** The newest open lead for the same person, or null. `excludeId` skips the lead being edited. */
export async function findOpenDuplicate(db: D1Database, probe: Probe, excludeId = 0): Promise<Lead | null> {
  const keys = duplicateKeys(probe);
  if (!keys.email && !keys.phoneKey) return null;
  const row = await db
    .prepare(
      `SELECT * FROM leads
        WHERE status <> 'Closed' AND id <> ?3
          AND ((?1 <> '' AND lower(email) = ?1) OR (?2 <> '' AND substr(phone_digits, -10) = ?2))
        ORDER BY id DESC LIMIT 1`,
    )
    .bind(keys.email, keys.phoneKey, excludeId)
    .first();
  return row ? (leads.fromRow(row) as Lead) : null;
}

/** LEAD_DEFAULTS plus the digits of the phone, for every new lead row. */
export const newLeadDefaults = (phone: string) => ({ ...LEAD_DEFAULTS, phoneDigits: phoneDigits(phone) });

type Incoming = Probe & { company?: string; service?: string; budget?: string };
const FILLABLE = ["email", "phone", "company", "service", "budget"] as const;

/** Blank contact fields on the existing lead that the new enquiry can fill. */
export function blanksFrom(existing: Lead, incoming: Incoming): Partial<Lead> {
  const filled = FILLABLE.filter((key) => !existing[key].trim() && (incoming[key] ?? "").trim());
  const change: Partial<Lead> = Object.fromEntries(filled.map((key) => [key, (incoming[key] ?? "").trim()]));
  return change.phone ? { ...change, phoneDigits: phoneDigits(change.phone) } : change;
}

/**
 * A public form, the chatbot or a booking from someone with an open lead: note it on that lead,
 * fill blanks, bump it and set it back to New. Returns the statements for the caller's batch.
 */
export function repeatEnquiry(db: D1Database, existing: Lead, incoming: Incoming, via: string, message: string, kind = "note"): D1PreparedStatement[] {
  const stamp = new Date().toISOString();
  const said = message.trim().slice(0, 500);
  return [
    leads.update(db, existing.id, { ...blanksFrom(existing, incoming), status: "New", updatedAt: stamp }),
    timelineEntry(db, "lead", existing.id, kind, `Wrote again via ${via}${said ? `: ${said}` : ""}`, null),
    ...logActivity(db, "lead", `Repeat enquiry from ${existing.name} (${via})`),
  ];
}
