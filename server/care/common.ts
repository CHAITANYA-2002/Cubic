import { addDays, istDate } from "../../shared/care";
import { can } from "../../shared/team";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import { HttpError } from "../http";

// Small helpers shared by the M5 route files.

export type Row = Record<string, unknown>;

export const nowIso = () => new Date().toISOString();
/** Today in India, where the firm files and renews. */
export const todayIst = () => istDate(nowIso());

export const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

export async function allRows(db: D1Database, sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await db.prepare(sql).bind(...params).all<Row>()).results ?? [];
}

export function found<T>(row: T | null, message: string): T {
  if (!row) throw new HttpError(404, message);
  return row;
}

/** Money roles (owner, admin) see amounts; delivery sees care work without prices. */
export const seesMoney = (user: UserRow) => can(user.role, "invoices");

export async function requireClient(db: D1Database, clientId: number): Promise<void> {
  const row = await db.prepare("SELECT 1 AS ok FROM clients WHERE id = ?").bind(clientId).first();
  if (!row) throw new HttpError(400, "Choose an existing account");
}

/** A linked project must exist and belong to the same account. */
export async function requireProjectOf(db: D1Database, projectId: number | null, clientId: number | null): Promise<void> {
  if (projectId === null) return;
  const row = await db.prepare("SELECT client_id FROM projects WHERE id = ?").bind(projectId).first<{ client_id: number }>();
  if (!row) throw new HttpError(400, "Choose an existing project");
  if (clientId !== null && Number(row.client_id) !== clientId) throw new HttpError(400, "That project belongs to another account");
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A YYYY-MM-DD query value, or the fallback when absent or malformed. */
export const dateParam = (value: string | undefined, fallback: string) => (value && DATE.test(value) ? value : fallback);
export const monthParam = (value: string | undefined, fallback: string) => (value && MONTH.test(value) ? value : fallback);

/** The bell timestamp for a threshold alert: the day it was crossed, never in the future. */
export function crossedAt(dueDate: string, threshold: number, day: string): string {
  const crossed = addDays(dueDate, -threshold);
  return `${crossed < day ? crossed : day}T03:30:00.000Z`;
}
