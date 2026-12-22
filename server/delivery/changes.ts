import { Hono } from "hono";
import {
  applyChangeRequest,
  changeRequestInput,
  changeRequestPatchInput,
  changeTransitionError,
  type ChangeRequest,
  type ChangeStatus,
} from "../../shared/delivery";
import type { Project } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { assertAdmin } from "../crm/access";
import { timelineEntry } from "../crm/timeline";
import { logActivity } from "../os/activity";
import { now } from "../os/records";
import { audit } from "../security/audit";
import { canMoney, loadProject, projectParam } from "./common";
import { changeRequests } from "./tables";

/** Change requests: Draft → Sent (client sees it) → Approved / Rejected, or Withdrawn. */
export const changeRoutes = new Hono<AppEnv>();

export type Decider = { name: string; ipHash: string; note: string; via: "portal" | "recorded" };

const forRole = (user: UserRow, change: ChangeRequest): ChangeRequest => (canMoney(user) ? change : { ...change, amount: 0 });

/**
 * Approves or rejects in one transaction. On approval the project gains the "Change: …" milestone,
 * the budget and the due date move, and both writes only land if the change is still in one of
 * `from` and the project is unchanged since it was read. Returns null when someone got there first.
 */
export async function decideChange(
  db: D1Database,
  change: ChangeRequest,
  project: Project,
  decision: "Approved" | "Rejected",
  decider: Decider,
  from: ReadonlyArray<ChangeStatus>,
  user: UserRow | null,
): Promise<ChangeRequest | null> {
  if (decision === "Approved" && change.currency !== project.currency) {
    throw new HttpError(409, `This change is priced in ${change.currency} but the project is in ${project.currency}. Fix the project currency first.`);
  }
  const stamp = now();
  const open = from.map(() => "?").join(", ");
  const applied = decision === "Approved" ? safeApply(project, change) : null;
  const projectWrite = applied
    ? [
        db
          .prepare(
            `UPDATE projects SET milestones = ?, budget_inr = ?, due_date = ?, updated_at = ?
              WHERE id = ? AND updated_at = ? AND EXISTS (SELECT 1 FROM change_requests WHERE id = ? AND status IN (${open}))`,
          )
          .bind(JSON.stringify(applied.milestones), applied.budgetInr, applied.dueDate, stamp, project.id, project.updatedAt, change.id, ...from),
      ]
    : [];
  const projectGuard = applied ? " AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND updated_at = ?)" : "";
  const changeWrite = db
    .prepare(
      `UPDATE change_requests SET status = ?, decided_at = ?, decided_by_name = ?, decided_ip_hash = ?, decision_note = ?, milestone_id = ?, updated_at = ?
        WHERE id = ? AND status IN (${open})${projectGuard} RETURNING *`,
    )
    .bind(decision, stamp, decider.name, decider.ipHash, decider.note, applied?.milestoneId ?? "", stamp, change.id, ...from, ...(applied ? [project.id, stamp] : []));
  const results = await db.batch([...projectWrite, changeWrite]);
  const saved = changeRequests.firstRow(results.at(-1));
  if (!saved) return null;
  const how = decider.via === "portal" ? "in the portal" : "(recorded by the team)";
  const summary = `Change ${decision.toLowerCase()} ${how} by ${decider.name}: ${change.title}${applied ? ` (+${change.extraDays} days)` : ""}`;
  await db.batch([timelineEntry(db, "project", project.id, "system", summary, user), ...logActivity(db, "project", summary)]);
  return saved;
}

function safeApply(project: Project, change: ChangeRequest) {
  try {
    return applyChangeRequest(project, change);
  } catch (error) {
    throw new HttpError(409, error instanceof Error ? error.message : "Could not add the change milestone");
  }
}

/** UPDATE … WHERE status = `from`, so a decision made meanwhile in the portal is never overwritten. */
async function guardedUpdate(db: D1Database, id: number, from: ChangeStatus, fields: Record<string, unknown>): Promise<ChangeRequest | null> {
  const entries = Object.entries(fields);
  const sql = `UPDATE change_requests SET ${entries.map(([column]) => `${column} = ?`).join(", ")} WHERE id = ? AND status = ? RETURNING *`;
  const row = await db.prepare(sql).bind(...entries.map(([, value]) => value), id, from).first();
  return row ? changeRequests.fromRow(row) : null;
}

changeRoutes.get("/api/os/projects/:id/changes", async (c) => {
  const project = await projectParam(c);
  const rows = await changeRequests.all(c.env.DB, "project_id = ?", [project.id]);
  return c.json(rows.map((row) => forRole(c.get("user"), row)));
});

changeRoutes.post("/api/os/projects/:id/changes", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const project = await projectParam(c);
  const input = changeRequestInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<ChangeRequest, "id"> = {
    ...input,
    projectId: project.id,
    currency: project.currency,
    amount: canMoney(user) ? input.amount : 0,
    status: "Draft",
    sentAt: "",
    decidedAt: "",
    decidedByName: "",
    decidedIpHash: "",
    decisionNote: "",
    milestoneId: "",
    createdBy: user.id,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const [inserted] = await db.batch([changeRequests.insert(db, row), timelineEntry(db, "project", project.id, "system", `Change request drafted: ${input.title}`, user)]);
  return c.json(forRole(user, changeRequests.firstRow(inserted) as ChangeRequest), 201);
});

changeRoutes.patch("/api/os/change-requests/:id", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const id = parseId(c);
  const change = await changeRequests.byId(db, id);
  if (!change) throw new HttpError(404, "Change request not found");
  const project = await loadProject(db, change.projectId);
  const input = changeRequestPatchInput.parse(await readJson(c));
  const target = input.status ?? change.status;
  const refused = changeTransitionError(change.status, target);
  if (refused) throw new HttpError(409, refused);

  const edited = await applyEdits(db, user, change, input);
  if (target === "Approved" || target === "Rejected") {
    if (target === change.status) return c.json(forRole(user, edited));
    assertAdmin(user);
    const name = (input.decidedByName ?? "").trim();
    if (name.length < 2) throw new HttpError(400, "Record who made the decision (their name, as in their email).");
    const decided = await decideChange(db, edited, project, target, { name, ipHash: "", note: input.note ?? "", via: "recorded" }, ["Draft", "Sent"], user);
    if (!decided) throw new HttpError(409, "This change request was decided or edited meanwhile. Reload it.");
    const before = { status: change.status, budgetInr: project.budgetInr, dueDate: project.dueDate };
    await (await audit(c, { action: "change.decision", entity: "change_request", entityId: id, before, after: { status: target, decidedByName: name, via: "recorded", amount: decided.amount, extraDays: decided.extraDays } })).run();
    return c.json(forRole(user, decided));
  }
  if (target === edited.status) return c.json(forRole(user, edited));
  const stamp = now();
  const moved = await guardedUpdate(db, id, edited.status, { status: target, updated_at: stamp, ...(target === "Sent" ? { sent_at: stamp } : {}) });
  if (!moved) throw new HttpError(409, "This change request was decided meanwhile. Reload it.");
  const label = target === "Sent" ? "sent to the client" : "withdrawn";
  await timelineEntry(db, "project", project.id, "system", `Change request ${label}: ${moved.title}`, user).run();
  return c.json(forRole(user, moved));
});

/** Title, description, days and amount change only while the request is a draft. */
async function applyEdits(db: D1Database, user: UserRow, change: ChangeRequest, input: ReturnType<typeof changeRequestPatchInput.parse>): Promise<ChangeRequest> {
  const fields: Record<string, unknown> = {};
  if (input.title !== undefined) fields.title = input.title;
  if (input.description !== undefined) fields.description = input.description;
  if (input.extraDays !== undefined) fields.extra_days = input.extraDays;
  if (input.amount !== undefined && canMoney(user)) fields.amount = input.amount;
  if (Object.keys(fields).length === 0) return change;
  if (change.status !== "Draft") throw new HttpError(409, "Only a draft change request can be edited. Withdraw it and draft a new one.");
  const saved = await guardedUpdate(db, change.id, "Draft", { ...fields, updated_at: now() });
  if (!saved) throw new HttpError(409, "This change request was sent or decided meanwhile. Reload it.");
  return saved;
}
