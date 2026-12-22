import { Hono, type Context } from "hono";
import {
  canSignOff,
  openOwed,
  portalDecisionInput,
  portalMilestoneInput,
  type PortalChange,
  type PortalDocument,
  type PortalOwed,
} from "../../shared/delivery";
import type { Client } from "../../shared/os";
import type { AppEnv } from "../env";
import { projects } from "../db/tables";
import { HttpError, readJson } from "../http";
import { clientByToken } from "../os/portal";
import { auditAs } from "../security/audit";
import { ipHash } from "../security/ip";
import { hit, LIMITS } from "../security/rate-limit";
import { recordApproval } from "./approvals";
import { decideChange } from "./changes";
import { all, str, today } from "./common";
import { changeRequests } from "./tables";

/**
 * Public, token-gated portal actions: change requests, milestone sign-off, shared files and the
 * "waiting on you" list. Writes are rate-limited and audited as the client.
 */
export const deliveryPortalRoutes = new Hono<AppEnv>();

async function portalClient(c: Context<AppEnv>): Promise<Client> {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  const client = await clientByToken(c.env.DB, c.req.param("token") ?? "");
  if (!client) throw new HttpError(404, "Portal not found");
  return client;
}

async function limitWrites(c: Context<AppEnv>): Promise<string> {
  const ip = await ipHash(c);
  if (await hit(c.env.DB, LIMITS.portal(ip))) throw new HttpError(429, "Too many requests. Please wait a few minutes and try again.");
  return ip;
}

const idParam = (c: Context<AppEnv>, name: string) => {
  const id = Number(c.req.param(name));
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, "Not found");
  return id;
};

/** The client's own project, or 404 (never reveals that another client's project exists). */
async function ownProject(c: Context<AppEnv>, client: Client, projectId: number) {
  const project = await projects.byId(c.env.DB, projectId);
  if (!project || project.clientId !== client.id) throw new HttpError(404, "Not found");
  return project;
}

deliveryPortalRoutes.get("/api/portal/:token/changes", async (c) => {
  const client = await portalClient(c);
  const rows = await all(
    c.env.DB,
    `SELECT cr.*, p.name AS project_name FROM change_requests cr JOIN projects p ON p.id = cr.project_id
      WHERE p.client_id = ? AND cr.status IN ('Sent', 'Approved', 'Rejected') ORDER BY cr.id DESC LIMIT 100`,
    [client.id],
  );
  const changes: PortalChange[] = rows.map((row) => {
    const { id, projectId, title, description, extraDays, currency, amount, status, sentAt, decidedAt, decidedByName } = changeRequests.fromRow(row);
    return { id, projectId, title, description, extraDays, currency, amount, status, sentAt, decidedAt, decidedByName, projectName: str(row.project_name) };
  });
  return c.json(changes);
});

deliveryPortalRoutes.post("/api/portal/:token/changes/:id/decision", async (c) => {
  const db = c.env.DB;
  const client = await portalClient(c);
  const ip = await limitWrites(c);
  const input = portalDecisionInput.parse(await readJson(c));
  const change = await changeRequests.byId(db, idParam(c, "id"));
  if (!change) throw new HttpError(404, "Not found");
  const project = await ownProject(c, client, change.projectId);
  if (change.status !== "Sent") throw new HttpError(409, "This change request has already been decided.");
  const decided = await decideChange(db, change, project, input.decision, { name: input.name, ipHash: ip, note: input.note, via: "portal" }, ["Sent"], null);
  if (!decided) throw new HttpError(409, "This change request changed while you were looking. Reload the page.");
  const actor = { id: null, name: `Client portal: ${input.name}` };
  await (await auditAs(c, actor, { action: "portal.decision", entity: "change_request", entityId: change.id, before: { status: "Sent" }, after: { status: decided.status, note: input.note } })).run();
  return c.json({ id: decided.id, status: decided.status, decidedAt: decided.decidedAt, decidedByName: decided.decidedByName });
});

deliveryPortalRoutes.post("/api/portal/:token/milestones/:projectId/:milestoneId/approve", async (c) => {
  const db = c.env.DB;
  const client = await portalClient(c);
  const ip = await limitWrites(c);
  const input = portalMilestoneInput.parse(await readJson(c));
  const project = await ownProject(c, client, idParam(c, "projectId"));
  const milestoneId = c.req.param("milestoneId") ?? "";
  const milestone = project.milestones.find((m) => m.id === milestoneId);
  if (!milestone) throw new HttpError(404, "Not found");
  const approved = Boolean(await db.prepare("SELECT 1 FROM milestone_approvals WHERE project_id = ? AND milestone_id = ?").bind(project.id, milestoneId).first());
  if (!canSignOff(milestone, approved)) throw new HttpError(409, approved ? "This milestone is already approved." : "This milestone is not ready for sign-off yet.");
  const saved = await recordApproval(db, project, { milestoneId, name: input.name, via: "portal", ipHash: ip, note: "" }, null);
  if (!saved) throw new HttpError(409, "This milestone is already approved.");
  await (await auditAs(c, { id: null, name: `Client portal: ${input.name}` }, { action: "portal.decision", entity: "milestone", entityId: `${project.id}:${milestoneId}`, after: { approved: true } })).run();
  return c.json({ milestoneId, approvedByName: saved.approvedByName, via: saved.via, at: saved.at }, 201);
});

deliveryPortalRoutes.get("/api/portal/:token/documents", async (c) => {
  const client = await portalClient(c);
  const rows = await all(c.env.DB, "SELECT * FROM client_documents WHERE client_id = ? AND visible_in_portal = 1 ORDER BY doc_date DESC, id DESC LIMIT 100", [client.id]);
  const documents: PortalDocument[] = rows.map((r) => ({
    id: Number(r.id),
    title: str(r.title),
    kind: str(r.kind) as PortalDocument["kind"],
    url: str(r.url),
    docDate: str(r.doc_date),
    projectId: r.project_id === null || r.project_id === undefined ? null : Number(r.project_id),
  }));
  return c.json(documents);
});

deliveryPortalRoutes.get("/api/portal/:token/owed", async (c) => {
  const client = await portalClient(c);
  const day = today();
  const rows = await projects.all(c.env.DB, "client_id = ? AND status != 'Delivered'", [client.id]);
  const owed: PortalOwed[] = rows.flatMap((project) =>
    openOwed(project.checklists).map((item) => ({
      projectId: project.id,
      projectName: project.name,
      id: item.id,
      label: item.label,
      due: item.due ?? "",
      overdue: Boolean(item.due) && (item.due ?? "") < day,
    })),
  );
  return c.json(owed.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")));
});
