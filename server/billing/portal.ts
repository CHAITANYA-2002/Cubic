import { Hono, type Context } from "hono";
import { portalDecisionInput } from "../../shared/billing";
import type { AppEnv } from "../env";
import { invoices } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { clientByToken } from "../os/portal";
import { hit, LIMITS } from "../security/rate-limit";
import { ipHash } from "../security/ip";
import { assertDecidable, decideQuote } from "./quotes";
import { loadBilling } from "./settings";
import { buildStatement } from "./statement";

/**
 * Public, token-gated billing routes for the client portal: accept or decline a quote, and the client's
 * own statement. Writes are rate-limited per IP. Mounted in server/app.ts before requireUser.
 */
export const billingPortalRoutes = new Hono<AppEnv>();

const notFound = "Portal not found";

function privateHeaders(c: Context<AppEnv>) {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
}

/** The client accepts or declines its own Sent, unexpired quote. The owner still runs Mark won. */
billingPortalRoutes.post("/api/portal/:token/quotes/:id/decision", async (c) => {
  privateHeaders(c);
  const db = c.env.DB;
  if (await hit(db, LIMITS.portal(await ipHash(c)))) throw new HttpError(429, "Too many requests. Please wait a few minutes and try again.");
  const client = await clientByToken(db, c.req.param("token"));
  if (!client) throw new HttpError(404, notFound);
  const quote = await invoices.byId(db, parseId(c));
  if (!quote || quote.clientId !== client.id || quote.kind !== "quote") throw new HttpError(404, "Quote not found");
  const input = portalDecisionInput.parse(await readJson(c));
  assertDecidable(quote, { allowExpired: false });
  const saved = await decideQuote(c, quote, input.decision, { user: null, name: `Client portal: ${input.name}` }, "");
  return c.json({ id: saved.id, status: saved.status, decidedAt: saved.decidedAt });
});

/** The client's statement, plus the foreign receiving account when the client is outside India. */
billingPortalRoutes.get("/api/portal/:token/statement", async (c) => {
  privateHeaders(c);
  const db = c.env.DB;
  const client = await clientByToken(db, c.req.param("token"));
  if (!client) throw new HttpError(404, notFound);
  const [statement, billing] = await Promise.all([buildStatement(db, client, "", ""), loadBilling(db)]);
  return c.json({ statement, receiving: client.country !== "IN" ? billing.foreign : null });
});
