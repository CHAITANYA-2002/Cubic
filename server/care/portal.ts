import { Hono, type Context } from "hono";
import { portalTicketInput, ticketDueBy, type PortalTicket, type Ticket } from "../../shared/care";
import type { AppEnv } from "../env";
import { HttpError, readJson } from "../http";
import { clientByToken } from "../os/portal";
import { ipHash } from "../security/ip";
import { hit, LIMITS } from "../security/rate-limit";
import { found, nowIso } from "./common";
import { tickets } from "./tables";
import { planFor } from "./tickets";

/**
 * Public, token-gated "raise a request" for the client portal. The client sees its own tickets and
 * only the notes marked visible to the client. Writes are rate-limited per IP (LIMITS.portal).
 */
export const carePortalRoutes = new Hono<AppEnv>();

const MAX_OPEN_PORTAL_TICKETS = 25;

function portalView(ticket: Ticket): PortalTicket {
  return {
    id: ticket.id,
    title: ticket.title,
    status: ticket.status,
    openedAt: ticket.openedAt,
    resolvedAt: ticket.resolvedAt,
    notes: ticket.log.filter((entry) => entry.visibleToClient).map(({ at, by, text }) => ({ at, by, text })),
  };
}

function noStore(c: Context<AppEnv>) {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
}

carePortalRoutes.get("/api/portal/:token/tickets", async (c) => {
  noStore(c);
  const db = c.env.DB;
  const client = await clientByToken(db, c.req.param("token"));
  if (!client) return c.json({ message: "Portal not found" }, 404);
  const rows = (await tickets.all(db, "client_id = ?", [client.id])).slice(0, 50);
  return c.json(rows.map(portalView));
});

carePortalRoutes.post("/api/portal/:token/tickets", async (c) => {
  noStore(c);
  const db = c.env.DB;
  if (await hit(db, LIMITS.portal(await ipHash(c)))) throw new HttpError(429, "Too many requests. Please try again in a few minutes.");
  const client = await clientByToken(db, c.req.param("token"));
  if (!client) return c.json({ message: "Portal not found" }, 404);
  const input = portalTicketInput.parse(await readJson(c));
  const open = await db
    .prepare("SELECT COUNT(*) AS n FROM tickets WHERE client_id = ? AND source = 'Portal' AND status <> 'Resolved'")
    .bind(client.id)
    .first<{ n: number }>();
  if (Number(open?.n ?? 0) >= MAX_OPEN_PORTAL_TICKETS) throw new HttpError(429, "You have many open requests already. We will reply to those first.");
  const plan = await planFor(db, client.id, null);
  const stamp = nowIso();
  const row: Omit<Ticket, "id"> = {
    clientId: client.id,
    projectId: null,
    carePlanId: plan?.id ?? null,
    title: input.title,
    body: input.body,
    priority: "Normal",
    status: "Open",
    source: "Portal",
    requesterName: input.name,
    assignedTo: null,
    minutes: 0,
    log: [],
    openedAt: stamp,
    dueBy: ticketDueBy(stamp, plan?.responseHours),
    firstResponseAt: "",
    resolvedAt: "",
    updatedAt: stamp,
  };
  const saved = found(tickets.firstRow(await tickets.insert(db, row).run()), "Request not saved");
  return c.json(portalView(saved), 201);
});
