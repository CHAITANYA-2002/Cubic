import type { ActivityItem } from "../../shared/extras";
import { istToday } from "../../shared/outreach";
import { seesEverything } from "../../shared/team";
import type { AlertContext, AlertProvider } from "../os/registry-types";
import { reconcileQuietly } from "./reconcile";

const WAIT_MS = 2 * 60 * 60 * 1000;
type Row = { id: number; name: string; company: string; source: string; created_at: string };

/** New leads (last 7 days, not imported, not duplicates) with no first reply after 2 hours. */
async function waitingLeads({ db, user, since }: AlertContext): Promise<ActivityItem[]> {
  const cutoff = new Date(Date.now() - WAIT_MS).toISOString();
  const mine = seesEverything(user.role) ? "" : " AND (assigned_to IS NULL OR assigned_to = ?)";
  const { results } = await db
    .prepare(
      `SELECT id, name, company, source, created_at FROM leads
       WHERE status = 'New' AND first_response_at = '' AND duplicate_of IS NULL AND page <> 'csv-import'
         AND created_at > ? AND created_at <= ?${mine} ORDER BY created_at DESC LIMIT 20`,
    )
    .bind(since, cutoff, ...(mine ? [user.id] : []))
    .all<Row>();
  return (results ?? []).map((r) => ({
    key: `lead-waiting-${r.id}`,
    kind: "lead-waiting",
    title: `Waiting over 2 h for a first reply: ${r.name}`,
    detail: [r.company, r.source].filter(Boolean).join(" · "),
    at: new Date(Date.parse(r.created_at) + WAIT_MS).toISOString(),
    href: `/admin/leads/${r.id}`,
  }));
}

/** M2 alert providers. The leads provider also runs the once-a-day sequence reconcile. */
export const outreachAlerts: AlertProvider[] = [
  {
    area: "leads",
    run: async (ctx) => {
      await reconcileQuietly(ctx.db, istToday());
      return waitingLeads(ctx);
    },
  },
];
