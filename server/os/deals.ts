import { Hono } from "hono";
import { isOpenStage, nextStageRules, overCapacity, stageAfterWin, trailingWinRate, winInput } from "../../shared/accounts";
import { dealInput, todayIso, type Client, type Deal, type Project } from "../../shared/os";
import type { AppEnv } from "../env";
import type { D1PreparedStatement } from "../db/d1";
import { raw, type RawSql } from "../db/sql";
import { clients, deals, leads, projects } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "./activity";
import { assertClientExists, buildDeal, now, required } from "./records";
import { allowedAssignee, assertMayTouch, scopeWhere } from "../crm/access";
import { clientRefByToken, contactInsert, newAccountRow, resolveAccountForLead } from "../crm/account-store";
import { CrmConflictError, readOptionalJson, stageConflict, withConflicts } from "../crm/conflict";
import { activeProjectCount, createDeal, hasProject, lostReasonStatement, moneyFor, resolveLinks, stageMoveStatements } from "../crm/deal-helpers";
import { stageHistoryEntry } from "../crm/tables";
import { timelineEntry } from "../crm/timeline";

export const dealRoutes = new Hono<AppEnv>();

dealRoutes.post(
  "/api/os/deals",
  withConflicts(async (c) => c.json(await createDeal(c.env.DB, c.get("user"), dealInput.parse(await readJson(c))), 201)),
);

/** Money is recomputed only when the body touches it, so a stage move never re-rates a deal. */
const touchesMoney = (body: Record<string, unknown>) => "currency" in body || "valueForeign" in body || "valueInr" in body;

dealRoutes.patch(
  "/api/os/deals/:id",
  withConflicts(async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const user = c.get("user");
    const previous = required(await deals.byId(db, id), "Deal not found");
    assertMayTouch(user, previous.assignedTo);
    const body = await readJson(c);
    const input = dealInput.parse({ ...previous, probability: undefined, ...body });
    const stamp = now();
    const rule = nextStageRules({
      from: previous.stage,
      to: input.stage,
      lostReasonCode: input.lostReasonCode,
      hasProject: previous.stage === "Won" ? await hasProject(db, id) : false,
      at: stamp,
      previous,
    });
    if (!rule.ok) throw stageConflict(rule);
    const links = await resolveLinks(db, input);
    const money = touchesMoney(body) ? await moneyFor(db, input) : { valueInr: previous.valueInr, valueForeign: previous.valueForeign, fxToInr: previous.fxToInr };
    const assignedTo = allowedAssignee(user, "assignedTo" in body ? input.assignedTo : undefined, previous.assignedTo);
    const next = { ...buildDeal({ ...input, ...links, ...money, assignedTo }, previous), ...money, ...rule.stamps };
    const moved = rule.moved ? stageMoveStatements(db, { id, title: next.title }, previous.stage, next.stage, user, stamp) : [];
    const lost = rule.moved && next.stage === "Lost" ? [lostReasonStatement(db, { ...next, id }, user)] : [];
    const reassigned = assignedTo !== previous.assignedTo ? [timelineEntry(db, "deal", id, "system", assignedTo ? `Reassigned (user #${assignedTo})` : "Unassigned", user)] : [];
    const [updated] = await db.batch([deals.update(db, id, next), ...moved, ...lost, ...reassigned]);
    return c.json(deals.firstRow(updated));
  }),
);

/** Trailing-90-day win rate and stage ages for the Pipeline header (scoped like the deal list). */
dealRoutes.get("/api/os/deals/stats", async (c) => {
  const user = c.get("user");
  const scope = scopeWhere(user);
  const rows = await deals.all(c.env.DB, scope.where, scope.params);
  const winRate = trailingWinRate(rows, todayIso());
  return c.json({ winRate90: winRate.rate, won90: winRate.won, lost90: winRate.lost, open: rows.filter((deal) => isOpenStage(deal.stage)).length });
});

type WinAccount = { ref: number | RawSql; contactRef: number | RawSql | null; statements: D1PreparedStatement[] };

/** The account a won deal lands on: its own (promoted to Client) or a new one with a primary contact. */
async function winAccount(db: AppEnv["Bindings"]["DB"], deal: Deal, stamp: string): Promise<WinAccount> {
  if (deal.clientId) {
    const account: Client = required(await clients.byId(db, deal.clientId), "Account not found");
    const stage = stageAfterWin(account.stage);
    const promote = stage !== account.stage ? [clients.update(db, account.id, { stage, updatedAt: stamp })] : [];
    return { ref: account.id, contactRef: deal.contactId, statements: promote };
  }
  const row = newAccountRow(
    { name: deal.contactName || deal.company || deal.title, company: deal.company, email: deal.email.toLowerCase(), phone: deal.phone, stage: "Client", source: deal.source, referredByClientId: deal.referredByClientId, currency: deal.currency },
    stamp,
  );
  const ref = clientRefByToken(row.portalToken);
  const person = { name: deal.contactName || row.name, email: deal.email, phone: deal.phone };
  const contactRef = raw("SELECT id FROM contacts WHERE client_id = (SELECT id FROM clients WHERE portal_token = ?) ORDER BY id LIMIT 1", [row.portalToken]);
  return { ref, contactRef, statements: [clients.insert(db, row), contactInsert(db, ref, person, stamp, true)] };
}

/**
 * Winning a deal promotes or creates the account and creates the project in one transaction, so
 * delivery starts from the same record. The unique index on projects.deal_id stops a double win.
 * Body {confirmOverCapacity?}: 409 {code:"capacity", active} when 2+ projects are Active or in Review.
 */
dealRoutes.post(
  "/api/os/deals/:id/win",
  withConflicts(async (c) => {
    const db = c.env.DB;
    const id = parseId(c);
    const user = c.get("user");
    const deal = required(await deals.byId(db, id), "Deal not found");
    assertMayTouch(user, deal.assignedTo);
    // A deal moved to Won by the old stage dropdown has no project yet and can still be won properly.
    if (await hasProject(db, id)) throw new HttpError(409, "This deal is already won and has a project.");
    if (deal.clientId) await assertClientExists(db, deal.clientId);
    const { confirmOverCapacity } = winInput.parse(await readOptionalJson(c));
    const active = await activeProjectCount(db);
    if (overCapacity(active) && !confirmOverCapacity)
      throw new CrmConflictError(409, { code: "capacity", active, message: `${active} projects are already active or in review. Win this one anyway?` });

    const stamp = now();
    const account = await winAccount(db, deal, stamp);
    const project: Omit<Project, "id" | "clientId"> & { clientId: number | RawSql } = {
      clientId: account.ref,
      dealId: deal.id,
      name: deal.title,
      service: deal.service,
      status: "Planning",
      startDate: todayIso(),
      dueDate: "",
      // Project money is in the deal's own currency.
      budgetInr: deal.currency === "INR" ? deal.valueInr : deal.valueForeign,
      milestones: [],
      updates: [],
      notes: deal.notes,
      leadUserId: null,
      currency: deal.currency,
      checklists: {},
      estimatedHours: 0,
      deliveredAt: "",
      createdAt: stamp,
      updatedAt: stamp,
    };
    const moved = deal.stage === "Won" ? [] : stageMoveStatements(db, deal, deal.stage, "Won", user, stamp);
    const statements = [
      ...account.statements,
      projects.insert(db, project),
      deals.update(db, id, { clientId: account.ref, contactId: account.contactRef, stage: "Won", probability: 100, wonAt: stamp, lostAt: "", stageChangedAt: stamp, updatedAt: stamp }),
      ...moved,
      ...logActivity(db, "deal", `Won: ${deal.title} — project created`),
    ];
    const offset = account.statements.length;
    const results = await db.batch(statements);
    const createdProject = projects.firstRow(results[offset]) as Project;
    const won = deals.firstRow(results[offset + 1]) as Deal;
    return c.json({ deal: won, clientId: createdProject.clientId, project: createdProject });
  }),
);

/** Qualify a lead: find or create its account and contact, then open a deal linked to both. */
dealRoutes.post("/api/os/leads/:id/convert", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const user = c.get("user");
  const lead = required(await leads.byId(db, id), "Lead not found");
  assertMayTouch(user, lead.assignedTo);

  const existing = await db.prepare("SELECT * FROM deals WHERE lead_id = ? ORDER BY id LIMIT 1").bind(id).first();
  if (existing) {
    await leads.update(db, id, { status: "Contacted" }).run();
    return c.json(deals.fromRow(existing), 201);
  }

  const stamp = now();
  const link = await resolveAccountForLead(db, lead, stamp);
  const input = dealInput.parse({
    title: `${lead.company || lead.name} — ${lead.service || "Enquiry"}`,
    company: lead.company,
    contactName: lead.name,
    email: lead.email,
    phone: lead.phone,
    source: lead.source || "Website form",
    service: lead.service,
    stage: "Qualified",
    nextAction: "Reply and book a discovery call",
    nextActionDate: todayIso(),
    leadId: id,
    clientId: link.clientId,
    contactId: link.contactId,
    referredByClientId: lead.referredByClientId,
    assignedTo: lead.assignedTo ?? user.id,
    notes: [lead.budget && `Stated budget: ${lead.budget}`, lead.message].filter(Boolean).join("\n\n"),
  });
  const row = { ...buildDeal(input), stageChangedAt: stamp };
  const [inserted] = await db.batch([
    deals.insert(db, row),
    stageHistoryEntry(db, raw("last_insert_rowid()"), "", "Qualified", stamp, user.id),
    leads.update(db, id, { status: "Contacted", clientId: link.clientId, contactId: link.contactId, updatedAt: stamp }),
    ...logActivity(db, "deal", `Lead qualified: ${row.title}`),
    timelineEntry(db, "lead", id, "system", link.created ? "Qualified into a deal; new prospect account created" : "Qualified into a deal on an existing account", user),
  ]);
  return c.json(deals.firstRow(inserted), 201);
});
