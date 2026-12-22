import type { Context } from "hono";
import type { Project } from "../../shared/os";
import { can } from "../../shared/team";
import type { D1Database } from "../db/d1";
import { projects, type UserRow } from "../db/tables";
import type { AppEnv } from "../env";
import { HttpError } from "../http";

export type Row = Record<string, unknown>;
export const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));
export const today = () => new Date().toISOString().slice(0, 10);

export async function all(db: D1Database, sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await db.prepare(sql).bind(...params).all<Row>()).results ?? [];
}

/** Money is shown only to roles with the invoices area (owner, admin). */
export const canMoney = (user: UserRow) => can(user.role, "invoices");

export async function loadProject(db: D1Database, id: number): Promise<Project> {
  const project = await projects.byId(db, id);
  if (!project) throw new HttpError(404, "Project not found");
  return project;
}

/** The project id from `:id`, loaded, or 404. */
export async function projectParam(c: Context<AppEnv>): Promise<Project> {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid id");
  return loadProject(c.env.DB, id);
}

/** True when any payment is recorded on an invoice for this project or for the deal it came from. */
export async function hasProjectPayment(db: D1Database, project: Pick<Project, "id" | "dealId">): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM payments p JOIN invoices i ON i.id = p.invoice_id
        WHERE i.project_id = ?1 OR (?2 IS NOT NULL AND i.deal_id = ?2) LIMIT 1`,
    )
    .bind(project.id, project.dealId)
    .first();
  return Boolean(row);
}

/** What a role without money access may see of a project: no budget, no milestone amounts. */
export const withoutMoney = (project: Project): Project => ({
  ...project,
  budgetInr: 0,
  milestones: project.milestones.map((m) => ({ ...m, amountInr: 0 })),
});

export const projectFor = (user: UserRow, project: Project): Project => (canMoney(user) ? project : withoutMoney(project));
