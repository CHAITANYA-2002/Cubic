import { z } from "zod";
import { BILLING_CURRENCIES } from "./money";

// Care, renewals and compliance (M5). Pure rules and input schemas shared by server and client.
// Dates are plain "YYYY-MM-DD" strings; timestamps are ISO strings from Date#toISOString.

export const CARE_PLAN_STATUSES = ["Active", "Paused", "Cancelled"] as const;
export const TICKET_PRIORITIES = ["Low", "Normal", "Urgent"] as const;
export const TICKET_STATUSES = ["Open", "Waiting on client", "Resolved"] as const;
export const TICKET_SOURCES = ["Portal", "Email", "WhatsApp", "Phone", "Manual"] as const;
export const RENEWAL_KINDS = ["Domain", "Hosting", "SSL", "Email", "SaaS", "Analytics", "Repo", "Other"] as const;
export const RENEWAL_OWNERS = ["CubicTech", "Client"] as const;
export const RENEWAL_BILLED_TO = ["CubicTech", "Client", "Rebilled"] as const;
export const RENEWAL_CYCLES = ["monthly", "quarterly", "annual", "one-off"] as const;
export const RENEWAL_STATUSES = ["Active", "Cancelled"] as const;
export const APPLIES_WHEN = ["always", "gst", "gst_monthly", "gst_qrmp", "gst_export", "tds", "advance_tax", "company"] as const;
export const ENTITY_TYPES = ["Undecided", "Sole proprietor", "Partnership", "LLP", "Private limited company", "One person company"] as const;
export const GST_SCHEMES = ["monthly", "qrmp"] as const;
export const ADVANCE_TAX_MODES = ["quarterly", "presumptive", "none"] as const;

export type RenewalCycle = (typeof RENEWAL_CYCLES)[number];
export type RenewalKind = (typeof RENEWAL_KINDS)[number];
export type AppliesWhen = (typeof APPLIES_WHEN)[number];

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalDate = isoDate.or(z.literal("")).default("");
const ref = z.coerce.number().int().positive().nullable().optional().default(null);
const amount = z.coerce.number().int().min(0).max(1_000_000_000);
const currency = z.enum(BILLING_CURRENCIES).default("INR");
const webUrl = text(300)
  .refine((value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value), "Use a full http(s):// link")
  .default("");
/** Labels only: a run of 6+ digits looks like a card or account number and is refused. */
const labelOnly = (max: number) =>
  text(max)
    .refine((value) => !/\d{6,}/.test(value.replace(/[\s-]/g, "")), "Store a label only, never a card, account number or secret")
    .default("");

// ---------------------------------------------------------------- inputs

export const carePlanInput = z.object({
  clientId: z.coerce.number().int().positive(),
  projectId: ref,
  tier: text(60).min(1, "Name the tier").default("Care"),
  currency,
  monthlyAmount: amount.default(0),
  responseHours: z.coerce.number().int().min(1).max(720).default(24),
  includedMinutes: z.coerce.number().int().min(0).max(100_000).default(0),
  startDate: isoDate,
  renewalDate: optionalDate,
  recurringInvoiceId: ref,
  status: z.enum(CARE_PLAN_STATUSES).default("Active"),
  notes: text(2000).default(""),
});

export const ticketInput = z.object({
  clientId: z.coerce.number().int().positive(),
  projectId: ref,
  carePlanId: ref,
  title: text(160).min(2, "Give the ticket a title"),
  body: text(4000).default(""),
  priority: z.enum(TICKET_PRIORITIES).default("Normal"),
  status: z.enum(TICKET_STATUSES).default("Open"),
  source: z.enum(TICKET_SOURCES).default("Manual"),
  requesterName: text(100).default(""),
  assignedTo: ref,
  minutes: z.coerce.number().int().min(0).max(100_000).default(0),
});

export const ticketLogInput = z.object({
  text: text(4000).min(1, "Write the note"),
  visibleToClient: z.boolean().default(false),
  minutes: z.coerce.number().int().min(0).max(1440).default(0),
});

export const portalTicketInput = z.object({
  title: text(160).min(3, "Add a short title"),
  body: text(4000).default(""),
  name: text(100).min(2, "Add your name"),
});

export const renewalInput = z.object({
  clientId: ref,
  projectId: ref,
  kind: z.enum(RENEWAL_KINDS).default("Other"),
  name: text(120).min(2, "Name the item"),
  provider: text(120).default(""),
  url: webUrl,
  accountOwner: z.enum(RENEWAL_OWNERS).default("CubicTech"),
  billedTo: z.enum(RENEWAL_BILLED_TO).default("CubicTech"),
  currency,
  amount: amount.default(0),
  cycle: z.enum(RENEWAL_CYCLES).default("annual"),
  nextRenewal: optionalDate,
  autoRenew: z.boolean().default(true),
  paymentLabel: labelOnly(60),
  vaultRef: labelOnly(120),
  cancelUrl: webUrl,
  status: z.enum(RENEWAL_STATUSES).default("Active"),
  notes: text(2000).default(""),
});

export const renewedInput = z.object({ date: isoDate.optional() });
export const subscriptionRenewedInput = z.object({ date: isoDate, amountInr: z.coerce.number().int().min(0).max(1_000_000_000) });

const mmdd = z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Use MM-DD");
const dayOfMonth = z.coerce.number().int().min(1).max(31);

/** A compliance item's due-date rule, stored as JSON in compliance_items.schedule. */
export const scheduleInput = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("monthly"),
    day: dayOfMonth,
    /** Skip periods that end a quarter (Jun, Sep, Dec, Mar): QRMP months 1-2 only. */
    skipQuarterEnd: z.boolean().optional().default(false),
    /** Period month "MM" → due "MM-DD", e.g. TDS for March is due 30 April. */
    overrides: z.record(z.string().regex(/^(0[1-9]|1[0-2])$/), mmdd).optional().default({}),
  }),
  z.object({ type: z.literal("quarterly"), day: dayOfMonth }),
  z.object({ type: z.literal("fixed"), dates: z.array(mmdd).min(1).max(12) }),
]);
export type ComplianceSchedule = z.infer<typeof scheduleInput>;

export const complianceItemPatchInput = z.object({
  active: z.boolean().optional(),
  leadDays: z.coerce.number().int().min(0).max(120).optional(),
  schedule: scheduleInput.optional(),
  notes: text(400).optional(),
});

export const filingInput = z.object({
  period: text(20).min(4, "Pick the period"),
  filedOn: isoDate,
  reference: text(80).default(""),
});

/** gstRegistered is optional in storage: until it is saved it follows "a GSTIN is set". */
export const complianceProfileInput = z.object({
  entityType: z.enum(ENTITY_TYPES).default("Undecided"),
  gstRegistered: z.boolean().optional(),
  gstScheme: z.enum(GST_SCHEMES).default("monthly"),
  deductsTds: z.boolean().default(false),
  advanceTax: z.enum(ADVANCE_TAX_MODES).default("quarterly"),
  exportsServices: z.boolean().default(false),
});

export type CarePlanInput = z.infer<typeof carePlanInput>;
export type TicketInput = z.infer<typeof ticketInput>;
export type RenewalInput = z.infer<typeof renewalInput>;
export type ComplianceProfileInput = z.infer<typeof complianceProfileInput>;
export type ComplianceProfile = Omit<ComplianceProfileInput, "gstRegistered"> & { gstRegistered: boolean };

// ---------------------------------------------------------------- records

type Stamped = { id: number; createdAt: string; updatedAt: string };
export type CarePlan = CarePlanInput & Stamped;
export type TicketLogEntry = { at: string; by: string; text: string; visibleToClient: boolean; minutes: number };
export type Ticket = TicketInput & {
  id: number;
  log: TicketLogEntry[];
  openedAt: string;
  dueBy: string;
  firstResponseAt: string;
  resolvedAt: string;
  updatedAt: string;
};
export type Renewal = RenewalInput & Stamped;
export type ComplianceItem = Stamped & {
  key: string;
  name: string;
  schedule: ComplianceSchedule;
  appliesWhen: string;
  active: boolean;
  leadDays: number;
  notes: string;
};
export type ComplianceFiling = { id: number; itemId: number; period: string; dueDate: string; filedOn: string; reference: string; filedBy: number | null; createdAt: string };

// ---------------------------------------------------------------- API views

export type CarePlanView = CarePlan & { clientName: string };
export type CarePlansResponse = { plans: CarePlanView[]; mrr: { inr: number; missingRates: string[] } | null };
export type TicketView = Ticket & { clientName: string; breached: boolean };
export type RenewalView = Renewal & { clientName: string };
export type ComplianceItemView = ComplianceItem & { applies: boolean };
export type DueEntry = { itemId: number; key: string; name: string; period: string; dueDate: string; leadDays: number; notes: string; filing: ComplianceFiling | null };
export type ComplianceCalendar = { profile: ComplianceProfile; from: string; to: string; due: DueEntry[] };
export type FilingView = ComplianceFiling & { itemName: string };
export type PortalTicket = { id: number; title: string; status: Ticket["status"]; openedAt: string; resolvedAt: string; notes: Array<{ at: string; by: string; text: string }> };
export type CareReport = {
  planId: number;
  month: string;
  ticketCount: number;
  resolved: number;
  medianFirstResponseMinutes: number | null;
  breaches: number;
  minutesUsed: number;
  minutesIncluded: number;
};

// ---------------------------------------------------------------- date helpers

const pad = (value: number) => String(value).padStart(2, "0");
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** A date, with the day clamped to the month's length (31 → 30, 29 Feb → 28 Feb). */
export function ymd(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y, m, d || 1];
}

export function addMonths(date: string, months: number): string {
  const [y, m, d] = parts(date);
  const index = y * 12 + (m - 1) + months;
  return ymd(Math.floor(index / 12), (index % 12) + 1, d);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The India (IST) calendar date of an ISO timestamp. */
export const istDate = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- compliance due-date engine

const isQuarterEnd = (month: number) => month % 3 === 0;
const yy = (year: number) => pad(year % 100);

/** "FY26-27-Q3" for the Indian financial year starting April `fyStart`. */
export const quarterPeriod = (fyStart: number, quarter: number) => `FY${yy(fyStart)}-${yy(fyStart + 1)}-Q${quarter}`;

function parseQuarter(period: string): { fyStart: number; quarter: number } | null {
  const match = /^FY(\d{2})-(\d{2})-Q([1-4])$/.exec(period);
  if (!match) return null;
  const first = Number(match[1]);
  if ((first + 1) % 100 !== Number(match[2])) return null;
  return { fyStart: 2000 + first, quarter: Number(match[3]) };
}

/** Due on `day` of the month after the quarter ends: Q1 → Jul, Q2 → Oct, Q3 → Jan, Q4 → Apr. */
function quarterlyDue(day: number, fyStart: number, quarter: number): string {
  const dueIndex = fyStart * 12 + 3 + quarter * 3; // April = index 3, plus 3 months per quarter
  return ymd(Math.floor(dueIndex / 12), (dueIndex % 12) + 1, day);
}

function monthlyDue(schedule: Extract<ComplianceSchedule, { type: "monthly" }>, period: string): string {
  const [year, month] = parts(period);
  const override = schedule.overrides?.[pad(month)];
  if (override) {
    const [overrideMonth, overrideDay] = override.split("-").map(Number);
    return ymd(overrideMonth >= month ? year : year + 1, overrideMonth, overrideDay);
  }
  const [nextYear, nextMonth] = parts(addMonths(`${period}-01`, 1));
  return ymd(nextYear, nextMonth, schedule.day);
}

/** The due date of one period, or null when the period is not valid for the schedule. */
export function dueDateForPeriod(schedule: ComplianceSchedule, period: string): string | null {
  if (schedule.type === "monthly") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return null;
    if (schedule.skipQuarterEnd && isQuarterEnd(parts(period)[1])) return null;
    return monthlyDue(schedule, period);
  }
  if (schedule.type === "quarterly") {
    const parsed = parseQuarter(period);
    return parsed ? quarterlyDue(schedule.day, parsed.fyStart, parsed.quarter) : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) return null;
  return schedule.dates.includes(period.slice(5)) ? period : null;
}

export type Occurrence = { period: string; dueDate: string };

/** Every period of a schedule whose due date falls in [from, to], soonest first. */
export function occurrences(schedule: ComplianceSchedule, from: string, to: string): Occurrence[] {
  const found: Occurrence[] = [];
  const [fromYear] = parts(from);
  const [toYear] = parts(to);
  if (schedule.type === "monthly") {
    for (let period = addMonths(from, -3).slice(0, 7); period <= to.slice(0, 7); period = addMonths(`${period}-01`, 1).slice(0, 7)) {
      const dueDate = dueDateForPeriod(schedule, period);
      if (dueDate) found.push({ period, dueDate });
    }
  } else if (schedule.type === "quarterly") {
    for (let fy = fromYear - 1; fy <= toYear; fy += 1) {
      for (let quarter = 1; quarter <= 4; quarter += 1) found.push({ period: quarterPeriod(fy, quarter), dueDate: quarterlyDue(schedule.day, fy, quarter) });
    }
  } else {
    for (let year = fromYear; year <= toYear; year += 1) {
      schedule.dates.forEach((date) => {
        const [month, day] = date.split("-").map(Number);
        const dueDate = ymd(year, month, day);
        found.push({ period: dueDate, dueDate });
      });
    }
  }
  return found.filter((o) => o.dueDate >= from && o.dueDate <= to).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Profile with gstRegistered resolved: an unsaved value follows "a GSTIN is set in Settings". */
export function resolveProfile(stored: ComplianceProfileInput, gstinSet: boolean): ComplianceProfile {
  return { ...stored, gstRegistered: stored.gstRegistered ?? gstinSet };
}

const COMPANY_TYPES: ReadonlySet<string> = new Set(["Private limited company", "One person company"]);

/** Whether an item's `applies_when` rule matches the firm's profile. Unknown rules never apply. */
export function applies(appliesWhen: string, profile: ComplianceProfile): boolean {
  switch (appliesWhen) {
    case "always":
      return true;
    case "gst":
      return profile.gstRegistered;
    case "gst_monthly":
      return profile.gstRegistered && profile.gstScheme === "monthly";
    case "gst_qrmp":
      return profile.gstRegistered && profile.gstScheme === "qrmp";
    case "gst_export":
      return profile.gstRegistered && profile.exportsServices;
    case "tds":
      return profile.deductsTds;
    case "advance_tax":
      return profile.advanceTax !== "none";
    case "company":
      return COMPANY_TYPES.has(profile.entityType);
    default:
      return false;
  }
}

/** The schedule after profile adjustments: presumptive advance tax is one instalment on 15 March. */
export function effectiveSchedule(item: Pick<ComplianceItem, "schedule" | "appliesWhen">, profile: ComplianceProfile): ComplianceSchedule {
  if (item.appliesWhen === "advance_tax" && profile.advanceTax === "presumptive" && item.schedule.type === "fixed") {
    return { type: "fixed", dates: ["03-15"] };
  }
  return item.schedule;
}

/** The computed due list: active, applicable items in range, each with its filing (if any). */
export function complianceDue(input: { items: ComplianceItem[]; filings: ComplianceFiling[]; profile: ComplianceProfile; from: string; to: string }): DueEntry[] {
  const filed = new Map(input.filings.map((filing) => [`${filing.itemId}|${filing.period}`, filing]));
  return input.items
    .filter((item) => item.active && applies(item.appliesWhen, input.profile))
    .flatMap((item) =>
      occurrences(effectiveSchedule(item, input.profile), input.from, input.to).map((o) => ({
        itemId: item.id,
        key: item.key,
        name: item.name,
        period: o.period,
        dueDate: o.dueDate,
        leadDays: item.leadDays,
        notes: item.notes,
        filing: filed.get(`${item.id}|${o.period}`) ?? null,
      })),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
}

/** Alert step for an unfiled item: its lead time, then 2 days out. Very old misses stop alerting. */
export function complianceThreshold(dueDate: string, today: string, leadDays: number): number | null {
  const left = daysBetween(today, dueDate);
  if (left < -60) return null;
  if (left <= 2) return 2;
  return left <= leadDays ? leadDays : null;
}

// ---------------------------------------------------------------- renewals

const CYCLE_MONTHS: Record<RenewalCycle, number> = { monthly: 1, quarterly: 3, annual: 12, "one-off": 0 };

/** The next renewal one cycle after `date`. One-off items have no next date (""). */
export function rollRenewal(date: string, cycle: RenewalCycle): string {
  const months = CYCLE_MONTHS[cycle];
  return months && date ? addMonths(date, months) : "";
}

/**
 * The first renewal date after `paidOn`, stepping whole cycles from `current` (or `paidOn` when
 * unset). Steps are taken from the anchor, so 31 Jan monthly gives 28 Feb then 31 Mar, not 28 Mar.
 */
export function nextRenewalAfter(current: string, cycle: RenewalCycle, paidOn: string): string {
  const months = CYCLE_MONTHS[cycle];
  if (!months) return "";
  const anchor = current || paidOn;
  for (let step = 1; step <= 1200; step += 1) {
    const next = addMonths(anchor, months * step);
    if (next > paidOn) return next;
  }
  return "";
}

/** Alert step for a renewal: 14 days out, then 3 days out (and overdue). */
export function renewalThreshold(nextRenewal: string, today: string): 14 | 3 | null {
  if (!nextRenewal) return null;
  const left = daysBetween(today, nextRenewal);
  if (left < -30) return null;
  if (left <= 3) return 3;
  return left <= 14 ? 14 : null;
}

const HOSTING_KINDS: ReadonlySet<string> = new Set(["Domain", "Hosting", "SSL", "Email"]);

/** Expense category used when a subscription renewal is logged. */
export const expenseCategoryFor = (kind: string) => (HOSTING_KINDS.has(kind) ? "Hosting & domains" : "Software & tools");

// ---------------------------------------------------------------- tickets and SLA

/** SLA deadline: opened + the plan's response hours. "" when no plan sets an SLA. */
export function ticketDueBy(openedAt: string, responseHours: number | null | undefined): string {
  if (!responseHours || responseHours <= 0) return "";
  return new Date(Date.parse(openedAt) + responseHours * 3_600_000).toISOString();
}

/** Breached = answered after the deadline, or still unanswered past it. */
export function isBreached(ticket: Pick<Ticket, "dueBy" | "firstResponseAt">, nowIso: string): boolean {
  if (!ticket.dueBy) return false;
  return ticket.firstResponseAt ? ticket.firstResponseAt > ticket.dueBy : nowIso > ticket.dueBy;
}

export function firstResponseMinutes(ticket: Pick<Ticket, "openedAt" | "firstResponseAt">): number | null {
  if (!ticket.firstResponseAt) return null;
  return Math.max(0, Math.round((Date.parse(ticket.firstResponseAt) - Date.parse(ticket.openedAt)) / 60_000));
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** What a status change does to the ticket's response and resolution stamps. */
export function statusStamps(previous: Pick<Ticket, "status" | "firstResponseAt" | "resolvedAt">, nextStatus: Ticket["status"], nowIso: string) {
  const leftOpen = previous.status === "Open" && nextStatus !== "Open";
  return {
    firstResponseAt: previous.firstResponseAt || (leftOpen ? nowIso : ""),
    resolvedAt: nextStatus === "Resolved" ? previous.resolvedAt || nowIso : "",
  };
}

/** Monthly care report for one plan: tickets opened in `month` (IST), SLA and minutes. */
export function careReport(plan: Pick<CarePlan, "id" | "includedMinutes">, tickets: Ticket[], month: string, nowIso: string): CareReport {
  const inMonth = tickets.filter((ticket) => istDate(ticket.openedAt).startsWith(month));
  const responses = inMonth.map(firstResponseMinutes).filter((value): value is number => value !== null);
  return {
    planId: plan.id,
    month,
    ticketCount: inMonth.length,
    resolved: inMonth.filter((ticket) => ticket.status === "Resolved").length,
    medianFirstResponseMinutes: median(responses),
    breaches: inMonth.filter((ticket) => isBreached(ticket, nowIso)).length,
    minutesUsed: inMonth.reduce((sum, ticket) => sum + ticket.minutes, 0),
    minutesIncluded: plan.includedMinutes,
  };
}

/** Human "3 h 20 m" for a minute count. */
export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 60) return `${minutes} m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} h ${minutes % 60} m` : `${hours} h`;
}
