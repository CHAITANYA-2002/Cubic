import { seesEverything } from "../../shared/team";
import type { ActivityItem } from "../../shared/extras";
import type { AlertProvider } from "../os/registry-types";

const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/**
 * Repeat enquiries: dedupe folds a second form, chat or booking into the open lead instead of
 * inserting one, so the built-in "new lead" item never fires. This puts it in the bell and Desk.
 */
const repeatEnquiries: AlertProvider = {
  area: "leads",
  run: async ({ db, user, since }) => {
    const mine = seesEverything(user.role) ? "" : " AND (l.assigned_to IS NULL OR l.assigned_to = ?2)";
    const { results } = await db
      .prepare(
        `SELECT t.id, t.at, t.text, l.id AS lead_id, l.name, l.company FROM timeline t JOIN leads l ON l.id = t.entity_id
          WHERE t.entity = 'lead' AND t.user_id IS NULL AND t.text LIKE 'Wrote again via %' AND t.at > ?1${mine}
          ORDER BY t.at DESC LIMIT 20`,
      )
      .bind(since, ...(mine ? [user.id] : []))
      .all<Record<string, unknown>>();
    return results.map(
      (r): ActivityItem => ({
        key: `lead-repeat-${str(r.id)}`,
        kind: "lead",
        title: `Wrote again: ${str(r.name)}`,
        detail: [r.company, str(r.text).replace(/^Wrote again via /, "").slice(0, 140)].map(str).filter(Boolean).join(" · "),
        at: str(r.at),
        href: `/admin/leads/${str(r.lead_id)}`,
      }),
    );
  },
};

/** M1 alert providers for the activity feed (bell and Desk). */
export const crmAlerts: AlertProvider[] = [repeatEnquiries];
