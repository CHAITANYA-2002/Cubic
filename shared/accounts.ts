import { z } from "zod";
import { ACCOUNT_STAGES, DEAL_STAGES, type Client, type Deal, type Project } from "./os";

// Sales CRM (M1): accounts, contacts, deal-stage integrity, dedupe and merge. Pure functions only,
// shared by the server and the admin UI and unit-tested in accounts.test.ts.

type DealStage = (typeof DEAL_STAGES)[number];
const DAY_MS = 86_400_000;

// ---------------------------------------------------------------- domains and phones

/** Personal mailbox providers: their domain says nothing about the company. */
export const FREE_MAIL_DOMAINS: ReadonlySet<string> = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "aol.com",
]);

/** Lower-cased domain of an email address, or "" when there is none. */
export function emailDomain(email: string): string {
  const at = email.trim().lastIndexOf("@");
  if (at < 1) return "";
  const domain = email.trim().slice(at + 1).toLowerCase();
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? domain : "";
}

/** True for gmail.com and friends. Accepts a domain or a whole address. */
export const isFreeMail = (value: string) => FREE_MAIL_DOMAINS.has(value.includes("@") ? emailDomain(value) : value.trim().toLowerCase());

/** Host of a website without scheme, "www." or path: "https://www.Acme.in/about" -> "acme.in". */
export function websiteDomain(url: string): string {
  const host = url.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#:]/)[0] ?? "";
  const bare = host.replace(/^www\./, "");
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(bare) ? bare : "";
}

/** The company domain for an account: the website first, else a non-free email domain. */
export function accountDomain(probe: { email?: string; website?: string }): string {
  const fromSite = websiteDomain(probe.website ?? "");
  if (fromSite) return fromSite;
  const fromMail = emailDomain(probe.email ?? "");
  return fromMail && !isFreeMail(fromMail) ? fromMail : "";
}

/** Digits only, as stored in leads.phone_digits. */
export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");

/** The last 10 digits, so "+91 98765 43210" and "098765-43210" match. "" when too short to trust. */
export function phoneKey(phone: string): string {
  const digits = phoneDigits(phone);
  return digits.length >= 7 ? digits.slice(-10) : "";
}

const normaliseName = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

// ---------------------------------------------------------------- account matching

export type ContactCandidate = { id: number; clientId: number; email: string };
export type AccountCandidate = { id: number; name: string; company: string; domain: string };
export type AccountMatch =
  | { by: "contact"; clientId: number; contactId: number }
  | { by: "domain"; clientId: number }
  | { by: "company"; clientId: number }
  | { by: "create" };

const lowestId = <T extends { id: number }>(rows: T[]) => [...rows].sort((a, b) => a.id - b.id)[0];

/**
 * Which account a lead belongs to. Precedence: a contact with the same email, then an account with
 * the same company domain, then the exact company name, else a new account.
 */
export function matchAccount(
  probe: { email: string; company: string; website?: string },
  data: { contacts: ContactCandidate[]; accounts: AccountCandidate[] },
): AccountMatch {
  const email = probe.email.trim().toLowerCase();
  const contact = email ? lowestId(data.contacts.filter((row) => row.email.trim().toLowerCase() === email)) : undefined;
  if (contact) return { by: "contact", clientId: contact.clientId, contactId: contact.id };
  const domain = accountDomain(probe);
  const byDomain = domain ? lowestId(data.accounts.filter((row) => row.domain.toLowerCase() === domain)) : undefined;
  if (byDomain) return { by: "domain", clientId: byDomain.id };
  const company = normaliseName(probe.company);
  const byName = company ? lowestId(data.accounts.filter((row) => normaliseName(row.company || row.name) === company)) : undefined;
  if (byName) return { by: "company", clientId: byName.id };
  return { by: "create" };
}

/** A qualified lead turns a Target into a Prospect; Clients, Partners and Churned keep their stage. */
export const stageAfterQualify = (stage: Client["stage"]): Client["stage"] => (stage === "Target" ? "Prospect" : stage);

/** Winning a deal makes a Target or Prospect a Client. */
export const stageAfterWin = (stage: Client["stage"]): Client["stage"] => (stage === "Target" || stage === "Prospect" ? "Client" : stage);

// ---------------------------------------------------------------- deal stages

export type StageStamps = Pick<Deal, "wonAt" | "lostAt" | "stageChangedAt">;
export type StageMove = {
  from: DealStage;
  to: DealStage;
  lostReasonCode: string;
  /** The deal already has a project (it went through the win flow). */
  hasProject: boolean;
  /** Only POST /win may move a deal to Won. */
  viaWin?: boolean;
  at: string;
  previous: StageStamps;
};
export type StageError = { ok: false; status: 400 | 409; code: "use_win" | "lost_reason" | "won_locked"; message: string };
export type StageResult = { ok: true; moved: boolean; stamps: StageStamps } | StageError;

/**
 * Stage integrity. Won only through the win flow; Lost needs a reason code; a won deal with a
 * project is closed; every move stamps stage_changed_at and sets or clears lost_at and won_at.
 */
export function nextStageRules(move: StageMove): StageResult {
  // Copy only the stamp fields: callers pass the whole previous deal and spread `stamps` last,
  // so returning `move.previous` itself would overwrite every edited field with its old value.
  if (move.from === move.to) {
    const { stageChangedAt, lostAt, wonAt } = move.previous;
    return { ok: true, moved: false, stamps: { stageChangedAt, lostAt, wonAt } };
  }
  if (move.to === "Won" && !move.viaWin)
    return { ok: false, status: 409, code: "use_win", message: "Use “Mark won” so the account and project are set up." };
  if (move.from === "Won" && move.hasProject)
    return { ok: false, status: 409, code: "won_locked", message: "This deal is won and has a project, so its stage is fixed." };
  if (move.to === "Lost" && !move.lostReasonCode)
    return { ok: false, status: 400, code: "lost_reason", message: "Pick why the deal was lost." };
  return {
    ok: true,
    moved: true,
    stamps: {
      stageChangedAt: move.at,
      lostAt: move.to === "Lost" ? move.at : "",
      wonAt: move.to === "Won" ? move.at : "",
    },
  };
}

/** A new deal may start in any stage but Won, and starts Lost only with a reason code. */
export function stageCheckOnCreate(stage: DealStage, lostReasonCode: string): StageError | null {
  if (stage === "Won") return { ok: false, status: 409, code: "use_win", message: "Save the deal first, then use “Mark won”." };
  if (stage === "Lost" && !lostReasonCode) return { ok: false, status: 400, code: "lost_reason", message: "Pick why the deal was lost." };
  return null;
}

export const isOpenStage = (stage: DealStage) => stage !== "Won" && stage !== "Lost";

/** Whole days the deal has sat in its current stage. */
export function daysInStage(deal: Pick<Deal, "stageChangedAt" | "createdAt">, now: Date): number {
  const since = Date.parse(deal.stageChangedAt || deal.createdAt);
  return Number.isFinite(since) ? Math.max(0, Math.floor((now.getTime() - since) / DAY_MS)) : 0;
}

/** Open deal cards turn red after this many days in one stage. */
export const STALE_STAGE_DAYS = 14;
export const isStaleInStage = (deal: Pick<Deal, "stage" | "stageChangedAt" | "createdAt">, now: Date) =>
  isOpenStage(deal.stage) && daysInStage(deal, now) > STALE_STAGE_DAYS;

/** INR equivalent of a foreign amount. A rate of 0 means "not set" and is refused. */
export function toInrValue(amount: number, rateToInr: number): number {
  if (!(rateToInr > 0)) throw new Error("Set the exchange rate in Settings → Billing first");
  return Math.round(amount * rateToInr);
}

/** The stored money fields of a deal: INR keeps value_inr; other currencies snapshot the rate. */
export function dealMoney(input: Pick<Deal, "currency" | "valueInr" | "valueForeign">, rateToInr: number): Pick<Deal, "valueInr" | "valueForeign" | "fxToInr"> {
  if (input.currency === "INR") return { valueInr: input.valueInr, valueForeign: 0, fxToInr: 1 };
  return { valueInr: toInrValue(input.valueForeign, rateToInr), valueForeign: input.valueForeign, fxToInr: rateToInr };
}

/** Won ÷ (won + lost) over deals closed in the trailing window, as a whole percentage. */
export function trailingWinRate(rows: Array<Pick<Deal, "stage" | "wonAt" | "lostAt">>, today: string, days = 90): { won: number; lost: number; rate: number } {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
  const inWindow = (iso: string) => iso !== "" && iso.slice(0, 10) >= from && iso.slice(0, 10) <= today;
  const won = rows.filter((row) => row.stage === "Won" && inWindow(row.wonAt)).length;
  const lost = rows.filter((row) => row.stage === "Lost" && inWindow(row.lostAt)).length;
  return { won, lost, rate: won + lost > 0 ? Math.round((won / (won + lost)) * 100) : 0 };
}

/** The win flow asks for confirmation when this many projects are already Active or in Review. */
export const CAPACITY_LIMIT = 2;
export const overCapacity = (activeProjects: number) => activeProjects >= CAPACITY_LIMIT;

// ---------------------------------------------------------------- account health

export const DORMANT_DAYS = 90;
export type Health = "active" | "quiet" | "dormant";

export function daysSince(iso: string, today: string): number {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((Date.parse(`${today}T23:59:59Z`) - at) / DAY_MS));
}

type HealthInput = { lastTouchAt: string; createdAt: string; openDeals: number; activeProjects: number };

/** No human touch (or creation) for 90 days. */
export const isDormant = (row: Pick<HealthInput, "lastTouchAt" | "createdAt">, today: string) => daysSince(row.lastTouchAt || row.createdAt, today) > DORMANT_DAYS;

/** Live work or a touch in 30 days = active; up to 90 days = quiet; beyond = dormant. */
export function healthOf(row: HealthInput, today: string): Health {
  if (row.activeProjects > 0 || row.openDeals > 0) return "active";
  const days = daysSince(row.lastTouchAt || row.createdAt, today);
  return days <= 30 ? "active" : days <= DORMANT_DAYS ? "quiet" : "dormant";
}

const HEALTH_RANK: Record<Health, number> = { dormant: 0, quiet: 1, active: 2 };

/** Least healthy first, then the longest without a touch. Returns a new array. */
export function sortByHealth<T extends HealthInput>(rows: readonly T[], today: string): T[] {
  return [...rows].sort((a, b) => {
    const rank = HEALTH_RANK[healthOf(a, today)] - HEALTH_RANK[healthOf(b, today)];
    return rank || daysSince(b.lastTouchAt || b.createdAt, today) - daysSince(a.lastTouchAt || a.createdAt, today);
  });
}

// ---------------------------------------------------------------- leads: dedupe, merge, close

type LeadLike = { id: number; email: string; phone: string; status: string };

export function duplicateKeys(lead: { email: string; phone: string }): { email: string; phoneKey: string } {
  return { email: lead.email.trim().toLowerCase(), phoneKey: phoneKey(lead.phone) };
}

export function isSamePerson(a: { email: string; phone: string }, b: { email: string; phone: string }): boolean {
  const ka = duplicateKeys(a);
  const kb = duplicateKeys(b);
  return (ka.email !== "" && ka.email === kb.email) || (ka.phoneKey !== "" && ka.phoneKey === kb.phoneKey);
}

/** Open leads that look like another open lead: id -> the oldest other lead it matches. */
export function possibleDuplicates(leads: readonly LeadLike[]): Map<number, number> {
  const open = leads.filter((lead) => lead.status !== "Closed").sort((a, b) => a.id - b.id);
  return new Map(
    open.flatMap((lead) => {
      const other = open.find((candidate) => candidate.id !== lead.id && isSamePerson(lead, candidate));
      return other ? [[lead.id, other.id] as const] : [];
    }),
  );
}

type MergeFields = {
  email: string;
  phone: string;
  company: string;
  service: string;
  budget: string;
  notes: string;
  clientId: number | null;
  contactId: number | null;
  referredByClientId: number | null;
  firstResponseAt: string;
};

/** What the surviving lead takes from the merged one: blank fields filled, notes appended. */
export function mergeLeadFields(into: MergeFields, from: MergeFields): Partial<MergeFields> {
  const text = (["email", "phone", "company", "service", "budget"] as const).filter((key) => !into[key].trim() && from[key].trim());
  const refs = (["clientId", "contactId", "referredByClientId"] as const).filter((key) => into[key] === null && from[key] !== null);
  const notes = from.notes.trim() && !into.notes.includes(from.notes.trim()) ? [into.notes.trim(), from.notes.trim()].filter(Boolean).join("\n\n") : null;
  const firstResponse = [into.firstResponseAt, from.firstResponseAt].filter(Boolean).sort()[0] ?? "";
  return {
    ...Object.fromEntries(text.map((key) => [key, from[key]])),
    ...Object.fromEntries(refs.map((key) => [key, from[key]])),
    ...(notes === null ? {} : { notes }),
    ...(firstResponse !== into.firstResponseAt ? { firstResponseAt: firstResponse } : {}),
  };
}

export type LeadCloseFields = { status: "New" | "Contacted" | "Closed"; closeReason: string; closeNote: string };

/**
 * Closing needs a reason; reopening clears it. Returns the close fields to write, or an error
 * message when the lead would end up Closed without a reason.
 */
export function leadCloseRule(current: LeadCloseFields, patch: Partial<LeadCloseFields>): { ok: true; fields: LeadCloseFields } | { ok: false; message: string } {
  const status = patch.status ?? current.status;
  if (status !== "Closed") return { ok: true, fields: { status, closeReason: "", closeNote: "" } };
  const closeReason = patch.closeReason ?? current.closeReason;
  // Leads closed before reasons existed stay editable; closing now (or changing the reason) needs one.
  const closing = current.status !== "Closed" || patch.closeReason !== undefined;
  if (!closeReason && closing) return { ok: false, message: "Pick a reason for closing the lead." };
  return { ok: true, fields: { status, closeReason, closeNote: patch.closeNote ?? current.closeNote } };
}

/** Timeline kinds that count as replying to a lead (sets leads.first_response_at once). */
export const RESPONSE_KINDS = ["call", "email", "whatsapp", "meeting"] as const;
export const isResponseKind = (kind: string) => (RESPONSE_KINDS as readonly string[]).includes(kind);

// ---------------------------------------------------------------- contacts and API shapes

const text = (max: number) => z.string().trim().max(max);
const email = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
const phone = text(30).refine((value) => value === "" || phoneDigits(value).length >= 7, "Enter a valid phone number");
const id = z.coerce.number().int().positive();

export const contactInput = z.object({
  name: text(120).min(2, "Name is required"),
  role: text(80).default(""),
  email: email.or(z.literal("")).default(""),
  phone: phone.default(""),
  linkedin: text(200).default(""),
  isPrimary: z.boolean().default(false),
  isBilling: z.boolean().default(false),
  isDecisionMaker: z.boolean().default(false),
  notes: text(1000).default(""),
});
export type ContactInput = z.infer<typeof contactInput>;
export type Contact = ContactInput & { id: number; clientId: number; createdAt: string; updatedAt: string };

export const winInput = z.object({ confirmOverCapacity: z.boolean().default(false) });
export const mergeInput = z.object({ intoId: id });
export const referInput = z.object({ partnerClientId: id, note: text(400).default("") });
export const accountStageFilter = z.enum(ACCOUNT_STAGES).or(z.literal("all")).catch("all");

export type AccountRow = Client & { lastTouchAt: string; dormant: boolean; openDeals: number; activeProjects: number; primaryContact: string };
export type AccountProject = Pick<Project, "id" | "name" | "status" | "service" | "startDate" | "dueDate"> & { budget: number | null; currency: string | null };
export type AccountLead = { id: number; name: string; status: string; source: string; createdAt: string };
export type AccountDetail = {
  account: Client;
  lastTouchAt: string;
  dormant: boolean;
  contacts: Contact[];
  deals: Deal[];
  projects: AccountProject[];
  leads: AccountLead[];
};
export type AccountTimelineEntry = { id: number; entity: string; entityId: number; kind: string; text: string; userName: string; at: string; label: string };

/** 409 bodies the UI branches on. */
export type CrmConflict =
  | { code: "use_win"; message: string }
  | { code: "won_locked"; message: string }
  | { code: "lost_reason"; message: string }
  | { code: "capacity"; message: string; active: number }
  | { code: "duplicate"; message: string; duplicateOf: number };

// ---------------------------------------------------------------- CSV rows

const nameIn = (names: ReadonlyMap<number, string>, ref: number | null) => (ref ? names.get(ref) ?? `#${ref}` : "");

export function dealCsvRows(deals: readonly Deal[], accountNames: ReadonlyMap<number, string>): string[][] {
  const header = ["Deal", "Account", "Contact", "Email", "Stage", "Currency", "Value", "Value (INR)", "Probability", "Source", "Referred by", "Service", "Next action", "Next action date", "Lost reason", "Won at", "Lost at", "Created"];
  const body = deals.map((deal) => [
    deal.title,
    nameIn(accountNames, deal.clientId) || deal.company,
    deal.contactName,
    deal.email,
    deal.stage,
    deal.currency,
    String(deal.currency === "INR" ? deal.valueInr : deal.valueForeign),
    String(deal.valueInr),
    String(deal.probability),
    deal.source,
    nameIn(accountNames, deal.referredByClientId),
    deal.service,
    deal.nextAction,
    deal.nextActionDate,
    [deal.lostReasonCode, deal.lostReason].filter(Boolean).join(": "),
    deal.wonAt.slice(0, 10),
    deal.lostAt.slice(0, 10),
    deal.createdAt.slice(0, 10),
  ]);
  return [header, ...body];
}

export function accountCsvRows(accounts: readonly AccountRow[]): string[][] {
  const header = ["Account", "Contact", "Stage", "Email", "Phone", "Website", "Domain", "Country", "Industry", "Source", "Open deals", "Active projects", "Last touch", "Dormant", "Created"];
  const body = accounts.map((row) => [
    row.company || row.name,
    row.primaryContact || row.name,
    row.stage,
    row.email,
    row.phone,
    row.website,
    row.domain,
    row.country,
    row.industry,
    row.source,
    String(row.openDeals),
    String(row.activeProjects),
    row.lastTouchAt.slice(0, 10),
    row.dormant ? "yes" : "no",
    row.createdAt.slice(0, 10),
  ]);
  return [header, ...body];
}
