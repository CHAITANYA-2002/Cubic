import { Hono } from "hono";
import { recordedApprovalInput, type MilestoneApproval } from "../../shared/delivery";
import type { Project } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import { HttpError, readJson } from "../http";
import { timelineEntry } from "../crm/timeline";
import { logActivity } from "../os/activity";
import { now } from "../os/records";
import { audit } from "../security/audit";
import { projectParam } from "./common";
import { milestoneApprovals } from "./tables";

/** Milestone sign-off. The client approves in the portal; the team records approvals sent by email. */
export const approvalRoutes = new Hono<AppEnv>();

export type ApprovalInput = { milestoneId: string; name: string; via: MilestoneApproval["via"]; ipHash: string; note: string };

export function findMilestone(project: Project, milestoneId: string) {
  const milestone = project.milestones.find((m) => m.id === milestoneId);
  if (!milestone) throw new HttpError(404, "Milestone not found");
  return milestone;
}

/** One approval per milestone (unique index). Returns null when it was already approved. */
export async function recordApproval(db: D1Database, project: Project, input: ApprovalInput, user: UserRow | null): Promise<MilestoneApproval | null> {
  const milestone = findMilestone(project, input.milestoneId);
  const row = await db
    .prepare(
      `INSERT INTO milestone_approvals (project_id, milestone_id, approved_by_name, via, ip_hash, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(project_id, milestone_id) DO NOTHING RETURNING *`,
    )
    .bind(project.id, input.milestoneId, input.name, input.via, input.ipHash, input.note, now())
    .first();
  if (!row) return null;
  const how = input.via === "portal" ? "in the portal" : "by email (recorded)";
  const text = `Milestone approved ${how} by ${input.name}: ${milestone.title}`;
  await db.batch([timelineEntry(db, "project", project.id, "system", text, user), ...logActivity(db, "project", `${project.name}: ${text}`)]);
  return milestoneApprovals.fromRow(row);
}

approvalRoutes.get("/api/os/projects/:id/approvals", async (c) => {
  const project = await projectParam(c);
  return c.json(await milestoneApprovals.all(c.env.DB, "project_id = ?", [project.id]));
});

approvalRoutes.post("/api/os/projects/:id/milestones/:mid/approve", async (c) => {
  const project = await projectParam(c);
  const milestoneId = c.req.param("mid");
  const input = recordedApprovalInput.parse(await readJson(c));
  const saved = await recordApproval(c.env.DB, project, { milestoneId, name: input.approvedByName, via: "recorded", ipHash: "", note: input.note }, c.get("user"));
  if (!saved) throw new HttpError(409, "This milestone is already approved.");
  await (await audit(c, { action: "milestone.approve", entity: "project", entityId: project.id, after: { milestoneId, approvedByName: input.approvedByName, via: "recorded" } })).run();
  return c.json(saved, 201);
});
