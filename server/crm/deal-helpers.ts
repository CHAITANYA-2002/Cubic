import { dealMoney, stageCheckOnCreate } from "../../shared/accounts";
import type { Deal, DealInput } from "../../shared/os";
import { seesEverything } from "../../shared/team";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { raw } from "../db/sql";
import { deals, type UserRow } from "../db/tables";
import { loadFx, serverRateFor } from "../fx";
import { HttpError } from "../http";
import { logActivity } from "../os/activity";
import { assertClientExists, buildDeal, now } from "../os/records";
import { allowedAssignee } from "./access";
import { stageConflict } from "./conflict";
import { stageHistoryEntry } from "./tables";
import { timelineEntry } from "./timeline";

type Money = Pick<Deal, "valueInr" | "valueForeign" | "fxToInr">;

/** value_inr, value_foreign and the rate snapshot. A missing rate for a foreign currency is a 400. */
export async function moneyFor(db: D1Database, input: Pick<Deal, "currency" | "valueInr" | "valueForeign">): Promise<Money> {
  if (input.currency === "INR") return dealMoney(input, 1);
  return dealMoney(input, serverRateFor(await loadFx(db), input.currency));
}

/** Checks the account and contact exist and belong together; a contact alone fills in its account. */
export async function resolveLinks(db: D1Database, input: Pick<Deal, "clientId" | "contactId">): Promise<Pick<Deal, "clientId" | "contactId">> {
  if (input.clientId) await assertClientExists(db, input.clientId);
  if (!input.contactId) return { clientId: input.clientId, contactId: null };
  const contact = await db.prepare("SELECT client_id FROM contacts WHERE id = ?").bind(input.contactId).first<{ client_id: number }>();
  if (!contact) throw new HttpError(400, "Choose an existing contact");
  if (input.clientId && Number(contact.client_id) !== input.clientId) throw new HttpError(400, "That contact belongs to another account");
  return { clientId: Number(contact.client_id), contactId: input.contactId };
}

export async function hasProject(db: D1Database, dealId: number): Promise<boolean> {
  return Boolean(await db.prepare("SELECT 1 AS ok FROM projects WHERE deal_id = ?").bind(dealId).first());
}

/** Projects that use delivery capacity right now. */
export async function activeProjectCount(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM projects WHERE status IN ('Active', 'Review')").first<{ n: number }>();
  return Number(row?.n ?? 0);
}

/**
 * History row, timeline line and activity entry for one stage move. The timeline text stays
 * "Stage: A → B" because migration 0005 parsed history out of exactly that shape.
 */
export function stageMoveStatements(db: D1Database, deal: Pick<Deal, "id" | "title">, from: string, to: string, user: UserRow | null, at: string): D1PreparedStatement[] {
  return [
    stageHistoryEntry(db, deal.id, from, to, at, user?.id ?? null),
    timelineEntry(db, "deal", deal.id, "system", `Stage: ${from} → ${to}`, user),
    ...logActivity(db, "deal", `${deal.title} moved to ${to}`),
  ];
}

/** The lost reason as its own timeline line, so the verbatim text is kept with the code. */
export const lostReasonStatement = (db: D1Database, deal: Pick<Deal, "id" | "lostReasonCode" | "lostReason">, user: UserRow) =>
  timelineEntry(db, "deal", deal.id, "system", `Lost: ${deal.lostReasonCode}${deal.lostReason ? ` — ${deal.lostReason}` : ""}`, user);

/**
 * Creates a deal the way POST /api/os/deals does (stage rules, links, currency, first history row).
 * Exported so other modules (outreach "promote to deal") share one code path.
 */
export async function createDeal(db: D1Database, user: UserRow, input: DealInput): Promise<Deal> {
  const refused = stageCheckOnCreate(input.stage, input.lostReasonCode);
  if (refused) throw stageConflict(refused);
  const assignedTo = seesEverything(user.role) ? input.assignedTo ?? user.id : allowedAssignee(user, input.assignedTo ?? user.id, user.id);
  const [links, money] = await Promise.all([resolveLinks(db, input), moneyFor(db, input)]);
  const stamp = now();
  const row = { ...buildDeal({ ...input, ...links, ...money, assignedTo }), ...money, stageChangedAt: stamp, lostAt: input.stage === "Lost" ? stamp : "", wonAt: "" };
  const [inserted] = await db.batch([
    deals.insert(db, row),
    // Straight after the insert, so last_insert_rowid() is the new deal.
    stageHistoryEntry(db, raw("last_insert_rowid()"), "", row.stage, stamp, user.id),
    ...logActivity(db, "deal", `Deal added by ${user.name}: ${row.title}`),
  ]);
  const deal = deals.firstRow(inserted);
  if (!deal) throw new Error("Deal insert returned no row");
  return deal;
}
