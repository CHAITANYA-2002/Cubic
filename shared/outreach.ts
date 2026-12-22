import { z } from "zod";
import type { TASK_PRIORITIES } from "./crm";
import { OUTREACH_STATUSES } from "./os";

type TaskPriority = (typeof TASK_PRIORITIES)[number];

// Outreach and follow-ups (M2): message templates, prefilled mailto / wa.me links, sequences,
// the daily reconcile decisions and the weekly outbound counters. Pure functions only.

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const ref = z.coerce.number().int().positive().nullable().optional().default(null);

// ---------------------------------------------------------------- dates (IST, the team's timezone)

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;

/** Today's date in India, YYYY-MM-DD. */
export const istToday = (now = new Date()) => new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

const daysInMonth = (year: number, monthIndex: number) => new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/** Same day N months later, clamped to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const clamped = Math.min(date, daysInMonth(target.getUTCFullYear(), target.getUTCMonth()));
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), clamped)).toISOString().slice(0, 10);
}

/** Monday of the week that contains `day`. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** Monday 00:00 IST of the week containing `day`, as a UTC ISO timestamp (for timeline `at`). */
export const weekStartIso = (day: string) => new Date(Date.parse(`${weekStart(day)}T00:00:00Z`) - IST_OFFSET_MS).toISOString();

// ---------------------------------------------------------------- recurring tasks

export type TaskRepeat = "" | "weekly" | "monthly" | "quarterly";

/** The next due date of a repeating task, counted from its due date (or today when it had none). */
export function nextDue(dueDate: string, repeat: TaskRepeat, today: string): string {
  const from = dueDate || today;
  if (repeat === "weekly") return addDays(from, 7);
  if (repeat === "monthly") return addMonths(from, 1);
  if (repeat === "quarterly") return addMonths(from, 3);
  return "";
}

// ---------------------------------------------------------------- message templates

export const TEMPLATE_CHANNELS = ["email", "whatsapp"] as const;
export const TEMPLATE_STAGES = ["inbound", "cold", "follow-up", "post-call", "delivery", "collections", "referral", "decline"] as const;
export type TemplateChannel = (typeof TEMPLATE_CHANNELS)[number];

export const templateInput = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,59}$/, "Use lowercase letters, digits and dashes"),
  name: text(120).min(2, "Name the template"),
  channel: z.enum(TEMPLATE_CHANNELS).default("email"),
  stage: z.enum(TEMPLATE_STAGES).or(z.literal("")).default(""),
  subject: text(200).default(""),
  body: text(5000).min(1, "Write the message"),
  active: z.boolean().default(true),
});
export type TemplateInput = z.infer<typeof templateInput>;
export type MessageTemplate = TemplateInput & { id: number; createdAt: string; updatedAt: string };

/** Placeholders a template may use. Anything else renders blank. */
export const PLACEHOLDERS = ["first_name", "name", "company", "service", "booking_link", "sender_name"] as const;

/** Fills {{placeholders}}; unknown or missing values become blank. */
export function renderTemplate(template: string, vars: Readonly<Record<string, string | undefined>>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_match, key: string) => vars[key.toLowerCase()] ?? "");
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

export type TemplateVarsInput = { name: string; company: string; service?: string; bookingLink?: string; senderName?: string; extra?: Record<string, string> };

export function templateVars(input: TemplateVarsInput): Record<string, string> {
  return {
    first_name: firstName(input.name),
    name: input.name.trim(),
    company: input.company.trim(),
    service: input.service?.trim() ?? "",
    booking_link: input.bookingLink ?? "",
    sender_name: input.senderName ?? "",
    ...input.extra,
  };
}

/** RFC 6068 mailto: line breaks become CRLF, everything else percent-encoded; the @ stays readable. */
export function mailtoUrl(to: string, subject: string, body: string): string {
  const encode = (value: string) => encodeURIComponent(value.replace(/\r?\n/g, "\r\n"));
  const params = [subject && `subject=${encode(subject)}`, body && `body=${encode(body)}`].filter(Boolean).join("&");
  return `mailto:${encodeURIComponent(to.trim()).replace(/%40/g, "@")}${params ? `?${params}` : ""}`;
}

/** wa.me link with the message prefilled. Without a number WhatsApp asks whom to send it to. */
export function whatsappUrl(phone: string, body: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}${body ? `?text=${encodeURIComponent(body)}` : ""}`;
}

// ---------------------------------------------------------------- sequences

export const SEQUENCE_KEYS = ["cold-3-touch", "after-delivery", "reactivate-90"] as const;
export type SequenceKey = (typeof SEQUENCE_KEYS)[number];
export const SEQUENCE_ENTITIES = ["lead", "deal", "client", "project"] as const;
export type SequenceEntity = (typeof SEQUENCE_ENTITIES)[number];

export type SequenceStep = { offsetDays: number; title: string; templateKey?: string; logKind?: "referral_ask"; priority?: TaskPriority };
export type SequenceDef = { key: SequenceKey; name: string; description: string; entities: readonly SequenceEntity[]; steps: readonly SequenceStep[] };

export const SEQUENCES: readonly SequenceDef[] = [
  {
    key: "cold-3-touch",
    name: "Cold 3-touch",
    description: "Three touches over 11 days, then close the file. Stops when they reply, are disqualified or a deal moves past Lead.",
    entities: ["client", "lead", "deal"],
    steps: [
      { offsetDays: 0, title: "Touch 1: first cold email (one observed thing, a small ask)", templateKey: "cold-touch-1", priority: "High" },
      { offsetDays: 4, title: "Touch 2: send something useful (teardown, notes, screenshot)", templateKey: "cold-touch-2" },
      { offsetDays: 11, title: "Touch 3: ask \"Should I close the file?\"", templateKey: "cold-touch-3" },
      { offsetDays: 12, title: "No reply? Mark Disqualified (no reply); re-approach in 6 months" },
    ],
  },
  {
    key: "after-delivery",
    name: "After delivery",
    description: "Check-in, testimonial, referral, first results and a care-plan offer over the 45 days after delivery.",
    entities: ["project", "client"],
    steps: [
      { offsetDays: 7, title: "Check in: is everything working as expected?", templateKey: "delivery-checkin" },
      { offsetDays: 14, title: "Ask for a testimonial", templateKey: "testimonial-ask" },
      { offsetDays: 21, title: "Ask for a referral", templateKey: "referral-ask", logKind: "referral_ask" },
      { offsetDays: 30, title: "Ask about first results since launch", templateKey: "results-check" },
      { offsetDays: 45, title: "Offer a care plan", templateKey: "care-offer" },
    ],
  },
  {
    key: "reactivate-90",
    name: "Reactivate (90 days quiet)",
    description: "One reconnect task for a past client with no active project and no touch for 90 days.",
    entities: ["client"],
    steps: [{ offsetDays: 0, title: "Reconnect with a past client (90 days quiet)", templateKey: "reactivate" }],
  },
];

export const sequenceByKey = (key: string): SequenceDef | undefined => SEQUENCES.find((def) => def.key === key);

export type PlannedTask = { step: number; title: string; dueDate: string; priority: TaskPriority };

/** The dated tasks of a run. With `notBefore`, steps already in the past are left out. */
export function sequenceTasks(def: SequenceDef, anchor: string, notBefore = ""): PlannedTask[] {
  return def.steps
    .map((step, index) => ({ step: index, title: step.title, dueDate: addDays(anchor, step.offsetDays), priority: step.priority ?? "Normal" }))
    .filter((task) => !notBefore || task.dueDate >= notBefore);
}

/** Which step a finished task was: by its generated title, else by its position in the run. */
export function stepOfTask(def: SequenceDef, title: string, position: number, runTaskCount: number): SequenceStep | undefined {
  return def.steps.find((step) => step.title === title) ?? (runTaskCount === def.steps.length ? def.steps[position] : undefined);
}

export const sequenceStartInput = z.object({
  key: z.enum(SEQUENCE_KEYS),
  entity: z.enum(SEQUENCE_ENTITIES),
  entityId: z.coerce.number().int().positive(),
  anchorDate: isoDate.or(z.literal("")).optional().default(""),
});

export const sequenceStopInput = z.object({ reason: text(200).default("Stopped by hand") });

export type SequenceRun = {
  id: number;
  sequenceKey: string;
  entity: SequenceEntity;
  entityId: number;
  anchorDate: string;
  startedAt: string;
  stoppedAt: string;
  stopReason: string;
  startedBy: number | null;
};

/** A run with its progress, for the Sequences view, the Targets list and the Tasks badge. */
export type SequenceRunView = SequenceRun & { name: string; label: string; openTasks: number; doneTasks: number; nextDue: string; nextTitle: string };

// ---------------------------------------------------------------- daily reconcile decisions

export type RunSnapshot = Pick<SequenceRun, "id" | "sequenceKey" | "entity" | "entityId" | "startedAt" | "stoppedAt"> & { openTasks: number };
export type ReconcileSnapshot = {
  runs: RunSnapshot[];
  projects: Array<{ id: number; clientId: number; status: string; deliveredAt: string }>;
  clients: Array<{ id: number; stage: string; outreachStatus: string; lastTouchAt: string; createdAt: string }>;
  deals: Array<{ id: number; clientId: number | null; stage: string }>;
  /** Only the leads that live lead runs point at. */
  leads: Array<{ id: number; status: string }>;
};
export type PlannedStart = { key: SequenceKey; entity: SequenceEntity; entityId: number; anchor: string };
export type PlannedStop = { runId: number; reason: string };

const LIVE_PROJECT = new Set(["Planning", "Active", "Review"]);
const isLive = (run: RunSnapshot) => run.stoppedAt === "";

/** 1. Delivered in the last 45 days and never had an after-delivery run. */
export function afterDeliveryStarts(s: ReconcileSnapshot, today: string): PlannedStart[] {
  const floor = addDays(today, -45);
  const had = new Set(s.runs.filter((r) => r.sequenceKey === "after-delivery" && r.entity === "project").map((r) => r.entityId));
  return s.projects
    .filter((p) => p.status === "Delivered" && p.deliveredAt !== "" && !had.has(p.id))
    .filter((p) => p.deliveredAt.slice(0, 10) >= floor && p.deliveredAt.slice(0, 10) <= today)
    .map((p) => ({ key: "after-delivery", entity: "project", entityId: p.id, anchor: p.deliveredAt.slice(0, 10) }));
}

/** 2. Clients with no live project, untouched for 90+ days and no reactivation run in 90 days. */
export function reactivationStarts(s: ReconcileSnapshot, today: string): PlannedStart[] {
  const floor = addDays(today, -90);
  const busy = new Set(s.projects.filter((p) => LIVE_PROJECT.has(p.status)).map((p) => p.clientId));
  const recent = new Set(
    s.runs.filter((r) => r.sequenceKey === "reactivate-90" && r.entity === "client" && (isLive(r) || r.startedAt.slice(0, 10) >= floor)).map((r) => r.entityId),
  );
  return s.clients
    .filter((c) => c.stage === "Client" && !busy.has(c.id) && !recent.has(c.id))
    .filter((c) => (c.lastTouchAt || c.createdAt).slice(0, 10) < floor)
    .map((c) => ({ key: "reactivate-90", entity: "client", entityId: c.id, anchor: today }));
}

/** 3. Cold runs stop on a reply, a disqualification, or a deal past Lead (or closed, for deal runs). */
export function coldStops(s: ReconcileSnapshot): PlannedStop[] {
  const clients = new Map(s.clients.map((c) => [c.id, c]));
  const deals = new Map(s.deals.map((d) => [d.id, d]));
  const advanced = new Set(s.deals.filter((d) => d.clientId !== null && d.stage !== "Lead").map((d) => d.clientId));
  return s.runs.filter((r) => isLive(r) && r.sequenceKey === "cold-3-touch").flatMap((run): PlannedStop[] => {
    if (run.entity === "client") {
      const client = clients.get(run.entityId);
      if (client && (client.outreachStatus === "Replied" || client.outreachStatus === "Disqualified")) return [{ runId: run.id, reason: client.outreachStatus }];
      if (advanced.has(run.entityId)) return [{ runId: run.id, reason: "Deal in progress" }];
    }
    if (run.entity === "deal") {
      const stage = deals.get(run.entityId)?.stage;
      if (stage === "Won" || stage === "Lost") return [{ runId: run.id, reason: `Deal ${stage.toLowerCase()}` }];
    }
    return [];
  });
}

/** 4. Lead runs stop when the lead is closed. */
export function leadStops(s: ReconcileSnapshot): PlannedStop[] {
  const closed = new Set(s.leads.filter((l) => l.status === "Closed").map((l) => l.id));
  return s.runs.filter((r) => isLive(r) && r.entity === "lead" && closed.has(r.entityId)).map((r) => ({ runId: r.id, reason: "Lead closed" }));
}

/** Housekeeping: runs whose record is gone, and runs with every task done. */
export function cleanupStops(s: ReconcileSnapshot): PlannedStop[] {
  const exists: Record<SequenceEntity, Set<number>> = {
    lead: new Set(s.leads.map((l) => l.id)),
    deal: new Set(s.deals.map((d) => d.id)),
    client: new Set(s.clients.map((c) => c.id)),
    project: new Set(s.projects.map((p) => p.id)),
  };
  return s.runs.filter(isLive).flatMap((run): PlannedStop[] => {
    if (!exists[run.entity].has(run.entityId)) return [{ runId: run.id, reason: "Record deleted" }];
    return run.openTasks === 0 ? [{ runId: run.id, reason: "Completed" }] : [];
  });
}

/** Everything the once-a-day reconcile should do. A run is stopped at most once (first reason wins). */
export function planReconcile(s: ReconcileSnapshot, today: string): { start: PlannedStart[]; stop: PlannedStop[] } {
  const stops = [...coldStops(s), ...leadStops(s), ...cleanupStops(s)];
  const stop = stops.filter((item, index) => stops.findIndex((other) => other.runId === item.runId) === index);
  return { start: [...afterDeliveryStarts(s, today), ...reactivationStarts(s, today)], stop };
}

// ---------------------------------------------------------------- targets (accounts at stage Target)

export const WEEKLY_RESEARCH_GOAL = 25;
export const REPLY_RATE_GOAL = 8;

const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "live.com", "icloud.com", "proton.me", "protonmail.com", "rediffmail.com"]);

/** Company domain from a website or a work email; "" for free-mail addresses. */
export function domainOf(website: string, email: string): string {
  const site = website.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0] ?? "";
  if (site.includes(".")) return site;
  const mailDomain = email.includes("@") ? email.trim().toLowerCase().split("@").pop() ?? "" : "";
  return mailDomain && !FREE_MAIL.has(mailDomain) ? mailDomain : "";
}

const targetFields = {
  company: text(160).min(2, "Company is required"),
  website: text(200).default(""),
  industry: text(80).default(""),
  size: text(40).default(""),
  city: text(120).default(""),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a 2-letter country code").default("IN"),
  buyerName: text(120).default(""),
  buyerRole: text(120).default(""),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254).or(z.literal("")).default(""),
  phone: text(30).default(""),
  linkedin: text(300).default(""),
  observedTrigger: text(400).default(""),
  wedgeService: text(100).default(""),
  warmth: z.coerce.number().int().min(0).max(10).default(0),
  researchedOn: isoDate.or(z.literal("")).default(""),
  outreachStatus: z.enum(OUTREACH_STATUSES).default("Researched"),
  notes: text(4000).default(""),
  assignedTo: ref,
};

export const targetInput = z.object({ ...targetFields, force: z.boolean().default(false) });
export type TargetInput = z.infer<typeof targetInput>;
/** Every field optional: only what is sent changes. */
export const targetPatchInput = z.object(targetFields).partial();
export type TargetPatch = z.infer<typeof targetPatchInput>;

export type TargetContact = { id: number; name: string; role: string; email: string; phone: string; linkedin: string };
export type TargetRow = {
  id: number;
  name: string;
  company: string;
  website: string;
  domain: string;
  industry: string;
  size: string;
  address: string;
  country: string;
  observedTrigger: string;
  warmth: number;
  wedgeService: string;
  researchedOn: string;
  outreachStatus: (typeof OUTREACH_STATUSES)[number];
  notes: string;
  assignedTo: number | null;
  createdAt: string;
  contact: TargetContact | null;
  lastTouchAt: string;
  run: SequenceRunView | null;
};

export type OutreachCounters = { weekStart: string; researched: number; researchGoal: number; contacted: number; replyRate: number; replyGoal: number; replied: number; reached: number };

/**
 * The weekly outbound numbers. Researched counts targets researched (or added) this week; contacted
 * counts accounts with a human touch this week; reply rate is all-time replied / reached.
 */
export function weeklyCounters(
  accounts: ReadonlyArray<{ outreachStatus: string; researchedOn: string; createdAt: string; stage: string }>,
  touches: ReadonlyArray<{ clientId: number; at: string }>,
  today: string,
): OutreachCounters {
  const monday = weekStart(today);
  const fromIso = weekStartIso(today);
  const researched = accounts.filter((a) => a.stage === "Target" && (a.researchedOn || a.createdAt.slice(0, 10)) >= monday).length;
  const contacted = new Set(touches.filter((t) => t.at >= fromIso).map((t) => t.clientId)).size;
  const replied = accounts.filter((a) => a.outreachStatus === "Replied").length;
  const reached = accounts.filter((a) => ["Contacted", "Replied", "Disqualified"].includes(a.outreachStatus)).length;
  const replyRate = reached ? Math.round((replied / reached) * 1000) / 10 : 0;
  return { weekStart: monday, researched, researchGoal: WEEKLY_RESEARCH_GOAL, contacted, replyRate, replyGoal: REPLY_RATE_GOAL, replied, reached };
}
