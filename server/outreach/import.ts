import { Hono } from "hono";
import { z } from "zod";
import { LEAD_SOURCES, manualLeadInput } from "../../shared/crm";
import { IMPORT_KINDS, IMPORT_MAX_ROWS, looseDate, normaliseDealRow, normaliseLeadRow, normaliseTargetRow, type ImportKind, type ImportResult } from "../../shared/csv";
import { DEAL_STAGES, LEAD_DEFAULTS, dealInput, type DealInput } from "../../shared/os";
import { domainOf, targetInput, type TargetInput } from "../../shared/outreach";
import type { ConsultationRequest } from "../../shared/schema";
import type { AppEnv } from "../env";
import type { D1Database, D1PreparedStatement } from "../db/d1";
import { deals, leads, type UserRow } from "../db/tables";
import { HttpError, readJson } from "../http";
import { logActivity } from "../os/activity";
import { buildDeal, now } from "../os/records";
import { audit } from "../security/audit";
import { targetStatements } from "./targets";

/** CSV import (rows already parsed and mapped in the browser). Guarded by the settings area. */
export const importRoutes = new Hono<AppEnv>();

const bodyInput = z.object({ rows: z.array(z.record(z.coerce.string().max(5000))).min(1, "The file has no rows").max(IMPORT_MAX_ROWS, `Import at most ${IMPORT_MAX_ROWS} rows at a time`) });

type Raw = Record<string, string>;
type Plan<T> = { result: ImportResult; creates: T[] };
type Keys = Set<string>;

const firstIssue = (error: z.ZodError) => {
  const issue = error.errors[0];
  return issue ? `${issue.path.join(".") || "row"}: ${issue.message}` : "Invalid row";
};
const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);
const lower = (value: string) => value.trim().toLowerCase();

async function keySet(db: D1Database, sql: string): Promise<Keys> {
  const { results } = await db.prepare(sql).all<{ k: string | null }>();
  return new Set((results ?? []).map((row) => String(row.k ?? "")).filter(Boolean));
}

/** Validates each row, then skips duplicates of existing records and of earlier rows in the file. */
function planRows<T>(kind: ImportKind, dryRun: boolean, rows: Raw[], parse: (row: Raw) => T | string, duplicate: (value: T) => string): Plan<T> {
  const result: ImportResult = { kind, dryRun, create: 0, skip: [], errors: [] };
  const creates: T[] = [];
  rows.forEach((raw, index) => {
    const row = index + 2;
    const parsed = parse(raw);
    if (typeof parsed === "string") return result.errors.push({ row, message: parsed });
    const reason = duplicate(parsed);
    if (reason) return result.skip.push({ row, reason });
    creates.push(parsed);
  });
  return { result: { ...result, create: creates.length }, creates };
}

async function planTargets(db: D1Database, rows: Raw[], dryRun: boolean): Promise<Plan<TargetInput>> {
  const [domains, names, emails] = await Promise.all([
    keySet(db, "SELECT domain AS k FROM clients WHERE domain <> ''"),
    keySet(db, "SELECT lower(company) AS k FROM clients UNION SELECT lower(name) FROM clients"),
    keySet(db, "SELECT lower(email) AS k FROM contacts WHERE email <> '' UNION SELECT lower(email) FROM clients WHERE email <> ''"),
  ]);
  return planRows(
    "targets",
    dryRun,
    rows,
    (raw) => {
      const parsed = targetInput.safeParse(normaliseTargetRow(raw));
      return parsed.success ? parsed.data : firstIssue(parsed.error);
    },
    (target) => {
      const domain = domainOf(target.website, target.email);
      const reason = domain && domains.has(domain) ? `Domain ${domain} is already an account` : names.has(lower(target.company)) ? `${target.company} is already an account` : target.email && emails.has(target.email) ? `${target.email} is already a contact` : "";
      if (domain) domains.add(domain);
      if (target.email) emails.add(target.email);
      names.add(lower(target.company));
      return reason;
    },
  );
}

type LeadRow = ReturnType<typeof manualLeadInput.parse> & { createdAt: string };

async function planLeads(db: D1Database, rows: Raw[], dryRun: boolean): Promise<Plan<LeadRow>> {
  const [emails, phones] = await Promise.all([
    keySet(db, "SELECT lower(email) AS k FROM leads WHERE email <> ''"),
    keySet(db, "SELECT substr(phone_digits, -10) AS k FROM leads WHERE length(phone_digits) >= 7"),
  ]);
  return planRows(
    "leads",
    dryRun,
    rows,
    (raw) => {
      const parsed = manualLeadInput.safeParse(normaliseLeadRow(raw, LEAD_SOURCES));
      const date = looseDate(raw.createdAt ?? "");
      return parsed.success ? { ...parsed.data, createdAt: date ? `${date}T00:00:00.000Z` : "" } : firstIssue(parsed.error);
    },
    (lead) => {
      const phone = phoneKey(lead.phone);
      const reason = lead.email && emails.has(lead.email) ? `${lead.email} is already a lead` : phone.length >= 7 && phones.has(phone) ? `${lead.phone} is already a lead` : "";
      if (lead.email) emails.add(lead.email);
      if (phone.length >= 7) phones.add(phone);
      return reason;
    },
  );
}

async function planDeals(db: D1Database, rows: Raw[], dryRun: boolean): Promise<Plan<DealInput>> {
  const [emails, titles] = await Promise.all([keySet(db, "SELECT lower(email) AS k FROM deals WHERE email <> ''"), keySet(db, "SELECT lower(title) AS k FROM deals")]);
  return planRows(
    "deals",
    dryRun,
    rows,
    (raw) => {
      const normalised = normaliseDealRow(raw, DEAL_STAGES);
      if (normalised.stage === "won") return "Won deals cannot be imported: import as Negotiation, then use Mark won so the project is created";
      const parsed = dealInput.safeParse(normalised);
      return parsed.success ? parsed.data : firstIssue(parsed.error);
    },
    (deal) => {
      const reason = deal.email && emails.has(deal.email) ? `A deal with ${deal.email} already exists` : titles.has(lower(deal.title)) ? `A deal called "${deal.title}" already exists` : "";
      if (deal.email) emails.add(deal.email);
      titles.add(lower(deal.title));
      return reason;
    },
  );
}

function leadStatement(db: D1Database, lead: LeadRow): D1PreparedStatement {
  const stamp = now();
  const row: Omit<ConsultationRequest, "id"> = {
    ...LEAD_DEFAULTS,
    name: lead.name, email: lead.email, phone: lead.phone, company: lead.company, service: lead.service, budget: lead.budget, message: lead.message,
    status: "New", notes: "", source: lead.source, assignedTo: lead.assignedTo, page: "csv-import", utm: "",
    phoneDigits: lead.phone.replace(/\D/g, ""), createdAt: lead.createdAt || stamp, updatedAt: stamp,
  };
  return leads.insert(db, row);
}

/** Each deal plus its first stage-history row (last_insert_rowid() is the deal just inserted). */
function dealStatements(db: D1Database, deal: DealInput, user: UserRow): D1PreparedStatement[] {
  const stamp = now();
  const row = { ...buildDeal({ ...deal, assignedTo: deal.assignedTo ?? user.id }), stageChangedAt: stamp, lostAt: deal.stage === "Lost" ? stamp : "" };
  return [deals.insert(db, row), db.prepare("INSERT INTO deal_stage_history (deal_id, from_stage, to_stage, at, user_id) VALUES (last_insert_rowid(), '', ?, ?, ?)").bind(row.stage, stamp, user.id)];
}

/** Batches of whole records, so a record's statements never straddle two batches. */
async function runInChunks(db: D1Database, groups: D1PreparedStatement[][], size = 40): Promise<void> {
  for (let i = 0; i < groups.length; i += size) await db.batch(groups.slice(i, i + size).flat());
}

importRoutes.post("/api/os/import/:kind", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const kind = c.req.param("kind") as ImportKind;
  if (!IMPORT_KINDS.includes(kind)) throw new HttpError(400, "Import targets, leads or deals");
  const dryRun = c.req.query("dryRun") === "1";
  const { rows } = bodyInput.parse(await readJson(c));
  const plan = kind === "targets" ? await planTargets(db, rows, dryRun) : kind === "leads" ? await planLeads(db, rows, dryRun) : await planDeals(db, rows, dryRun);
  if (dryRun || plan.creates.length === 0) return c.json(plan.result);

  const groups: D1PreparedStatement[][] =
    kind === "targets"
      ? (plan.creates as TargetInput[]).map((target) => targetStatements(db, target, user.id))
      : kind === "leads"
        ? (plan.creates as LeadRow[]).map((lead) => [leadStatement(db, lead)])
        : (plan.creates as DealInput[]).map((deal) => dealStatements(db, deal, user));
  await runInChunks(db, groups);
  const summary = { kind, created: plan.result.create, skipped: plan.result.skip.length, errors: plan.result.errors.length };
  await db.batch([...logActivity(db, kind === "deals" ? "deal" : kind === "leads" ? "lead" : "client", `CSV import by ${user.name}: ${summary.created} ${kind}`), await audit(c, { action: "import.apply", entity: kind, after: summary })]);
  return c.json(plan.result);
});
