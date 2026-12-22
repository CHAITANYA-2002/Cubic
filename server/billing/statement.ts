import { Hono } from "hono";
import { z } from "zod";
import { invoiceBalance, receivableSummary, statementLines, type Statement } from "../../shared/billing";
import { todayIso, type Client } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import { clients, invoices } from "../db/tables";
import { HttpError } from "../http";
import { required } from "../os/records";
import { creditNotes, payments } from "./tables";

const isoOrBlank = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).default("");
const rangeQuery = z.object({ from: isoOrBlank, to: isoOrBlank });

/** Invoices, payments, TDS and credit notes for one client with a running balance per currency. */
export async function buildStatement(db: D1Database, client: Client, from: string, to: string): Promise<Statement> {
  const [invoiceRows, paymentRows, creditRows] = await Promise.all([
    invoices.all(db, "client_id = ? AND kind = 'invoice'", [client.id]),
    payments.all(db, "client_id = ?", [client.id]),
    creditNotes.all(db, "client_id = ?", [client.id]),
  ]);
  const open = invoiceRows
    .filter((i) => i.status === "Sent" || i.status === "Part-paid")
    .map((i) => ({ dueDate: i.dueDate, currency: i.currency, balance: invoiceBalance(i, paymentRows.filter((p) => p.invoiceId === i.id), creditRows.filter((cn) => cn.invoiceId === i.id)).balance }));
  const withTds = paymentRows.filter((p) => p.tds > 0);
  return {
    client: { id: client.id, name: client.name, company: client.company },
    from,
    to,
    sections: statementLines({ invoices: invoiceRows, payments: paymentRows, creditNotes: creditRows, from, to }),
    receivable: receivableSummary(open, todayIso()),
    tds: { withheld: withTds.length, certificatesPending: withTds.filter((p) => !p.tdsCertificate).length },
  };
}

/** Mounted behind requireUser + the "invoices" area (GUARDS: /api/os/billing/*). */
export const statementRoutes = new Hono<AppEnv>();

statementRoutes.get("/api/os/billing/statement/:clientId", async (c) => {
  const clientId = Number(c.req.param("clientId"));
  if (!Number.isInteger(clientId) || clientId <= 0) throw new HttpError(400, "Invalid client");
  const { from, to } = rangeQuery.parse({ from: c.req.query("from") ?? "", to: c.req.query("to") ?? "" });
  const client = required(await clients.byId(c.env.DB, clientId), "Client not found");
  return c.json(await buildStatement(c.env.DB, client, from, to));
});
