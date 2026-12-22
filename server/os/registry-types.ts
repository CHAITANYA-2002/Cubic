import type { ActivityItem, SearchHit } from "../../shared/extras";
import type { Area } from "../../shared/team";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";

/** What an alert provider gets: the signed-in user, the feed's `since` floor and today's date. */
export type AlertContext = { db: D1Database; user: UserRow; since: string; day: string };

/** Adds items to the bell / Desk feed. Runs only when the user's role has `area`. */
export type AlertProvider = { area: Area; run: (ctx: AlertContext) => Promise<ActivityItem[]> };

/**
 * One global-search source. `sql` must filter with `LIKE ?1` (the pattern); when `scoped` names an
 * assignment column, sales and delivery only get rows assigned to them or unassigned.
 */
export type SearchSource = {
  area: Area;
  kind: SearchHit["kind"];
  scoped?: string;
  sql: string;
  map: (row: Record<string, unknown>) => Omit<SearchHit, "kind">;
};
