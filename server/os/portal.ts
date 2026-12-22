import { Hono } from "hono";
import { PORTAL_HIDDEN_STAGES, type PortalApproval, type PortalViewV2 } from "../../shared/delivery";
import { invoiceTotals, type Client } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { clients, invoices, projects } from "../db/tables";
import { milestoneApprovals } from "../delivery/tables";
import { loadSettings } from "./settings";

/** Public, token-gated. Returns only the one client's own projects and issued documents. */
export const portalRoutes = new Hono<AppEnv>();

const notFound = { message: "Portal not found" };

/**
 * The client behind a portal token, or null. Rejects anything that is not 48 lowercase hex
 * characters, and accounts that are a Target or a Partner: they are not clients, so no portal.
 */
export async function clientByToken(db: D1Database, token: string): Promise<Client | null> {
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  const row = await db.prepare("SELECT * FROM clients WHERE portal_token = ?").bind(token).first();
  const client = row ? clients.fromRow(row) : null;
  return client && !PORTAL_HIDDEN_STAGES.includes(client.stage) ? client : null;
}

async function approvalsByProject(db: D1Database, clientId: number): Promise<Map<number, PortalApproval[]>> {
  const rows = await milestoneApprovals.all(db, "project_id IN (SELECT id FROM projects WHERE client_id = ?)", [clientId]);
  return rows.reduce((map, { projectId, milestoneId, approvedByName, via, at }) => {
    const list = [...(map.get(projectId) ?? []), { milestoneId, approvedByName, via, at }];
    return new Map(map).set(projectId, list);
  }, new Map<number, PortalApproval[]>());
}

portalRoutes.get("/api/portal/:token", async (c) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  const db = c.env.DB;
  const client = await clientByToken(db, c.req.param("token"));
  if (!client) return c.json(notFound, 404);

  const [projectRows, invoiceRows, settings, approvals] = await Promise.all([
    projects.all(db, "client_id = ?", [client.id]),
    invoices.all(db, "client_id = ? AND status NOT IN ('Draft', 'Cancelled')", [client.id]),
    loadSettings(db),
    approvalsByProject(db, client.id),
  ]);
  const { invoicePrefix: _prefix, paymentTermsDays: _terms, ...business } = settings;

  const view: PortalViewV2 = {
    client: { name: client.name, company: client.company, email: client.email, gstin: client.gstin, address: client.address },
    business,
    projects: projectRows.map(({ id, name, service, status, startDate, dueDate, milestones, updates, currency }) => ({
      id,
      name,
      service,
      status,
      startDate,
      dueDate,
      milestones,
      currency,
      updates: updates.filter((update) => update.visibleToClient),
      approvals: approvals.get(id) ?? [],
    })),
    invoices: invoiceRows.map((invoice) => ({ ...invoice, totals: invoiceTotals(invoice) })),
  };
  return c.json(view);
});
