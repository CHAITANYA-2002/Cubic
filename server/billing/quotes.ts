import { Hono, type Context } from "hono";
import { decisionInput, quoteStatus, QUOTE_DECISIONS } from "../../shared/billing";
import { invoiceLabel, todayIso, type Invoice } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1PreparedStatement } from "../db/d1";
import { invoices, type UserRow } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { timelineEntry } from "../crm/timeline";
import { logActivity } from "../os/activity";
import { required } from "../os/records";
import { audit, auditAs } from "../security/audit";

export type Decision = (typeof QUOTE_DECISIONS)[number];
/** Who decided: a signed-in team member, or the client in the portal (user null, name "Client portal: …"). */
export type Decider = { user: UserRow | null; name: string };

/** Only a Sent quote can be decided. The portal also refuses an expired one; the owner may record it late. */
export function assertDecidable(quote: Invoice, opts: { allowExpired: boolean }) {
  if (quote.kind !== "quote") throw new HttpError(400, "Only quotes can be accepted or declined.");
  if (quote.status !== "Sent") throw new HttpError(409, quote.status === "Draft" ? "Send the quote before recording a decision." : `This quote is already ${quote.status}.`);
  if (!opts.allowExpired && quoteStatus(quote, todayIso()) === "Expired") throw new HttpError(409, "This quote has expired. Ask for a fresh one.");
}

/** Status, decision stamp, deal timeline entry, activity and audit row in one batch. Returns the saved quote. */
export async function decideQuote(c: Context<AppEnv>, quote: Invoice, decision: Decision, decider: Decider, note: string): Promise<Invoice> {
  const db = c.env.DB;
  const stamp = new Date().toISOString();
  const label = invoiceLabel(quote);
  const deal = quote.dealId ? await db.prepare("SELECT id FROM deals WHERE id = ?").bind(quote.dealId).first<{ id: number }>() : null;
  const text = `Quote ${label} ${decision.toLowerCase()} by ${decider.name}${note ? `: ${note}` : ""}`;
  const auditInput = { action: "invoice.status", entity: "invoice", entityId: quote.id, before: { status: quote.status }, after: { status: decision, decidedBy: decider.name } };
  const statements: D1PreparedStatement[] = [
    invoices.update(db, quote.id, { status: decision, decidedAt: stamp, decidedBy: decider.name, updatedAt: stamp }),
    ...(deal ? [timelineEntry(db, "deal", deal.id, "system", text, decider.user)] : []),
    ...logActivity(db, "invoice", text),
    decider.user ? await audit(c, auditInput) : await auditAs(c, { id: null, name: decider.name }, { ...auditInput, action: "portal.decision" }),
  ];
  const [saved] = await db.batch(statements);
  return required(invoices.firstRow(saved));
}

/** Mounted behind requireUser + the "invoices" area. */
export const quoteRoutes = new Hono<AppEnv>();

quoteRoutes.post("/api/os/invoices/:id/decision", async (c) => {
  const quote = required(await invoices.byId(c.env.DB, parseId(c)), "Quote not found");
  const input = decisionInput.parse(await readJson(c));
  assertDecidable(quote, { allowExpired: true });
  const user = c.get("user");
  const saved = await decideQuote(c, quote, input.decision, { user, name: user.name }, input.note);
  return c.json({ dealId: saved.dealId, quote: saved });
});
