import { accountDomain, matchAccount, stageAfterQualify, type AccountCandidate, type ContactCandidate } from "../../shared/accounts";
import { CLIENT_DEFAULTS, type Client, type ClientInput, type Lead } from "../../shared/os";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { raw, type RawSql } from "../db/sql";
import { clients } from "../db/tables";
import { newPortalToken } from "../os/records";
import { contacts } from "./tables";

// Find-or-create for accounts (clients) and contacts. Shared by lead convert, deal win, the
// Accounts tab and any module that creates an account (e.g. outreach targets).

export type AccountSeed = Partial<ClientInput> & { name: string };
type Person = { name: string; email: string; phone: string };

/** A full clients row with defaults, a derived domain and a fresh portal token. */
export function newAccountRow(seed: AccountSeed, stamp: string): Omit<Client, "id"> {
  const base: ClientInput = { company: "", email: "", phone: "", gstin: "", address: "", notes: "", ...CLIENT_DEFAULTS, ...seed };
  return { ...base, domain: base.domain || accountDomain(base), portalToken: newPortalToken(), createdAt: stamp, updatedAt: stamp };
}

/** The id of a client inserted earlier in the same batch, found by its unique portal token. */
export const clientRefByToken = (token: string): RawSql => raw("SELECT id FROM clients WHERE portal_token = ?", [token]);

/** A contact row for the caller's batch. The first contact of an account is primary and billing. */
export function contactInsert(db: D1Database, clientId: number | RawSql, person: Person, stamp: string, primary: boolean): D1PreparedStatement {
  return contacts.insert(db, {
    clientId,
    name: person.name.trim() || person.email.trim() || "Contact",
    role: "",
    email: person.email.trim().toLowerCase(),
    phone: person.phone.trim(),
    linkedin: "",
    isPrimary: primary,
    isBilling: primary,
    isDecisionMaker: false,
    notes: "",
    createdAt: stamp,
    updatedAt: stamp,
  });
}

/** Last human touch on an account, from the shared view. */
export async function lastTouchOf(db: D1Database, clientId: number): Promise<string> {
  const row = await db.prepare("SELECT last_touch_at FROM v_account_last_touch WHERE client_id = ?").bind(clientId).first<{ last_touch_at: string }>();
  return row?.last_touch_at ?? "";
}

const normalise = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

async function candidatesFor(db: D1Database, lead: Pick<Lead, "email" | "company">) {
  const email = lead.email.trim().toLowerCase();
  const domain = accountDomain({ email });
  const company = normalise(lead.company);
  const [contactRows, accountRows] = await Promise.all([
    email ? db.prepare("SELECT id, client_id, email FROM contacts WHERE lower(email) = ?").bind(email).all<Record<string, unknown>>() : Promise.resolve({ results: [] }),
    db
      .prepare(
        `SELECT id, name, company, domain FROM clients
          WHERE (?1 <> '' AND lower(domain) = ?1) OR (?2 <> '' AND lower(trim(company)) = ?2) OR (?2 <> '' AND company = '' AND lower(trim(name)) = ?2)`,
      )
      .bind(domain, company)
      .all<Record<string, unknown>>(),
  ]);
  const contactsFound: ContactCandidate[] = contactRows.results.map((r) => ({ id: Number(r.id), clientId: Number(r.client_id), email: String(r.email) }));
  const accountsFound: AccountCandidate[] = accountRows.results.map((r) => ({ id: Number(r.id), name: String(r.name), company: String(r.company), domain: String(r.domain) }));
  return { contacts: contactsFound, accounts: accountsFound };
}

export type AccountLink = { clientId: number; contactId: number | null; created: boolean };

/**
 * The account and contact for a qualified lead (matchAccount precedence). A new account starts as a
 * Prospect; an existing Target becomes a Prospect. Writes immediately and returns the ids.
 */
export async function resolveAccountForLead(db: D1Database, lead: Lead, stamp: string): Promise<AccountLink> {
  if (lead.clientId) return { clientId: lead.clientId, contactId: lead.contactId, created: false };
  const match = matchAccount({ email: lead.email, company: lead.company }, await candidatesFor(db, lead));
  const person = { name: lead.name, email: lead.email, phone: lead.phone };
  if (match.by === "create") {
    const row = newAccountRow(
      { name: lead.name, company: lead.company, email: lead.email.trim().toLowerCase(), phone: lead.phone, stage: "Prospect", source: lead.source, referredByClientId: lead.referredByClientId, assignedTo: lead.assignedTo },
      stamp,
    );
    const [client, contact] = await db.batch([clients.insert(db, row), contactInsert(db, clientRefByToken(row.portalToken), person, stamp, true)]);
    const clientId = Number(client.results[0]?.id);
    return { clientId, contactId: Number(contact.results[0]?.id) || null, created: true };
  }
  const account = await clients.byId(db, match.clientId);
  const nextStage = account ? stageAfterQualify(account.stage) : null;
  const bump = account && nextStage !== account.stage ? [clients.update(db, account.id, { stage: nextStage ?? account.stage, updatedAt: stamp })] : [];
  if (match.by === "contact") {
    if (bump.length) await db.batch(bump);
    return { clientId: match.clientId, contactId: match.contactId, created: false };
  }
  const hasContacts = await db.prepare("SELECT 1 AS ok FROM contacts WHERE client_id = ? LIMIT 1").bind(match.clientId).first();
  const results = await db.batch([...bump, contactInsert(db, match.clientId, person, stamp, !hasContacts)]);
  return { clientId: match.clientId, contactId: Number(results[results.length - 1]?.results[0]?.id) || null, created: false };
}
