import { Hono } from "hono";
import { z } from "zod";
import { defaultChecklists, gateApplies, isChecklistEmpty, keepMoneyFields, kickoffGate } from "../../shared/delivery";
import { projectInput, type Project, type ProjectInput } from "../../shared/os";
import type { BillingCurrency } from "../../shared/money";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { projects, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { loadFx, serverRateFor } from "../fx";
import { timelineEntry } from "../crm/timeline";
import { canMoney, hasProjectPayment, projectFor } from "../delivery/common";
import { logActivity } from "./activity";
import { assertClientExists, now, required } from "./records";

/** Projects. Mounted behind requireUser + the "projects" area. */
export const projectRoutes = new Hono<AppEnv>();

const concurrency = z.object({ expectedUpdatedAt: z.string().max(40).optional() });

/** Saving a project in a foreign currency needs that exchange rate set first (money convention). */
async function assertRate(db: D1Database, currency: BillingCurrency): Promise<void> {
  if (currency !== "INR") serverRateFor(await loadFx(db), currency);
}

/**
 * A currency change re-denominates the stored amounts without converting them. Once money has been
 * billed or a change request approved in the old currency, that would silently change real figures.
 */
async function assertCurrencyChange(db: D1Database, projectId: number, currency: BillingCurrency): Promise<void> {
  const billed = await db
    .prepare(
      `SELECT 1 AS ok FROM invoices WHERE project_id = ?1 AND kind = 'invoice' AND status NOT IN ('Draft', 'Cancelled')
       UNION ALL SELECT 1 AS ok FROM change_requests WHERE project_id = ?1 AND status = 'Approved' LIMIT 1`,
    )
    .bind(projectId)
    .first();
  if (billed) throw new HttpError(409, "This project already has issued invoices or approved change requests in its currency. Its currency cannot be changed.");
  await assertRate(db, currency);
}

async function assertGate(db: D1Database, from: Project["status"] | null, input: ProjectInput, checklists: unknown, project: Pick<Project, "id" | "dealId">) {
  if (!gateApplies(from, input.status)) return;
  const gate = kickoffGate(checklists, await hasProjectPayment(db, project));
  if (!gate.ok) throw new HttpError(409, `Before work starts, tick ${gate.missing.join(" and ")} on the Kickoff checklist, or record a payment.`);
}

/** Roles without money access cannot set amounts on a new project. */
const scrubMoney = (user: UserRow, input: ProjectInput): ProjectInput =>
  canMoney(user) ? input : { ...input, budgetInr: 0, milestones: input.milestones.map((m) => ({ ...m, amountInr: 0 })) };

projectRoutes.post("/api/os/projects", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const input = scrubMoney(user, projectInput.parse(await readJson(c)));
  await assertClientExists(db, input.clientId);
  await assertRate(db, input.currency);
  const checklists = defaultChecklists();
  await assertGate(db, null, input, checklists, { id: 0, dealId: input.dealId });
  const stamp = now();
  const row = { ...input, checklists, deliveredAt: input.status === "Delivered" ? stamp : "", createdAt: stamp, updatedAt: stamp };
  const [inserted] = await db.batch([projects.insert(db, row), ...logActivity(db, "project", `Project started: ${row.name}`)]);
  return c.json(projectFor(user, required(projects.firstRow(inserted))), 201);
});

projectRoutes.patch("/api/os/projects/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const previous = required(await projects.byId(db, id));
  const body = await readJson(c);
  const { expectedUpdatedAt } = concurrency.parse(body);
  if (expectedUpdatedAt && expectedUpdatedAt !== previous.updatedAt) {
    throw new HttpError(409, "Someone else changed this project since you opened it. Reload it and try again.");
  }
  const merged = projectInput.parse({ ...previous, ...body });
  const input = canMoney(user) ? merged : keepMoneyFields(previous, merged);
  await assertClientExists(db, input.clientId);
  if (input.currency !== previous.currency) await assertCurrencyChange(db, id, input.currency);
  // Projects made before 0005 (or by the win flow) start with {}: seed the playbook checklists.
  // Otherwise the column is left alone, so a tick saved meanwhile is never overwritten.
  const seeded = isChecklistEmpty(previous.checklists) ? { checklists: defaultChecklists() } : {};
  await assertGate(db, previous.status, input, seeded.checklists ?? previous.checklists, previous);

  const stamp = now();
  const deliveredAt = input.status === "Delivered" ? previous.deliveredAt || stamp : "";
  const statusChanged =
    previous.status === input.status
      ? []
      : [...logActivity(db, "project", `${input.name} is now ${input.status}`), timelineEntry(db, "project", id, "system", `Status: ${previous.status} → ${input.status}`, user)];
  const [updated] = await db.batch([projects.update(db, id, { ...input, ...seeded, deliveredAt, updatedAt: stamp }), ...statusChanged]);
  return c.json(projectFor(user, required(projects.firstRow(updated))));
});
