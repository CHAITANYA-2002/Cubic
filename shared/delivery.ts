import { z } from "zod";
import { documentInput, type ClientDocument } from "./extras";
import type { BillingCurrency } from "./money";
import type { ChecklistItem, Milestone, PortalView, Project, ProjectChecklists, ProjectInput } from "./os";

// Delivery (M4): project gates and checklists, change requests, milestone sign-off, time and the
// project money strip. Pure logic only; the server and the UI both import it.

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const amount = z.coerce.number().int().min(0).max(1_000_000_000);
const ref = z.coerce.number().int().positive().nullable().optional().default(null);

export const MAX_MILESTONES = 40;
export const SILENT_AFTER_DAYS = 7;
export const PAUSE_AFTER_DAYS = 15;

// ---------------------------------------------------------------- checklists

export const CHECKLIST_SECTIONS = ["kickoff", "clientOwes", "dod", "handover", "close"] as const;
export type ChecklistSection = (typeof CHECKLIST_SECTIONS)[number];
export type FullChecklists = Record<ChecklistSection, ChecklistItem[]>;

export const CHECKLIST_LABELS: Record<ChecklistSection, string> = {
  kickoff: "Kickoff",
  clientOwes: "Client owes us",
  dod: "Definition of done",
  handover: "Handover",
  close: "Close",
};

/** Kickoff item ids the Planning → Active gate looks at. */
export const GATE_ITEMS = { sow: "sow", deposit: "deposit" } as const;

// From firm/playbooks/delivery.md. The playbook's "signed SOW and deposit" is split in two so the
// gate can name what is missing.
const DEFAULT_ITEMS: Record<ChecklistSection, ReadonlyArray<readonly [string, string]>> = {
  kickoff: [
    [GATE_ITEMS.sow, "Signed SOW received"],
    [GATE_ITEMS.deposit, "Deposit received"],
    ["repo", "Repository created in the client's account, principal added as a collaborator"],
    ["channel", "Shared channel agreed (WhatsApp or Slack), response times stated in writing"],
    ["weekly", "Weekly Friday update slot confirmed"],
    ["contact", "Single point of contact named on the client side, in writing"],
    ["milestones", "Milestones and dates agreed"],
    ["owes", "Everything the client owes us listed with dates (Client owes us)"],
  ],
  clientOwes: [
    ["content", "Content"],
    ["access", "Logins and access (shared through a password manager)"],
    ["approvals", "Approvals"],
    ["brand", "Brand assets"],
  ],
  dod: [
    ["mobile", "Works on mobile, tested at 375px width"],
    ["console", "No console errors"],
    ["lighthouse", "Lighthouse performance above 85"],
    ["a11y", "Basic accessibility: keyboard navigation, alt text, contrast"],
    ["analytics", "Analytics installed and verified"],
    ["secrets", "Secrets in environment variables, never in the repository"],
    ["readme", "README explains how to run, build and deploy"],
    ["walkthrough", "Client walked through it live on a call, questions answered"],
    ["handover-doc", "Handover document delivered: what it is, how to change it, who to call"],
  ],
  handover: [
    ["repo-link", "Repository"],
    ["hosting", "Hosting and deployment account"],
    ["domain", "Domain and DNS"],
    ["analytics-account", "Analytics account"],
    ["env", "Environment variables (password-manager entry name)"],
  ],
  close: [
    ["final-invoice", "Final invoice sent the day of delivery"],
    ["success", "Handed to client success for the retention and referral sequence"],
    ["postmortem", "Post-mortem written: estimate versus actual, what surprised us"],
    ["case-study", "Case study drafted while the details are fresh"],
  ],
};

export function defaultChecklists(): FullChecklists {
  const build = (section: ChecklistSection) => DEFAULT_ITEMS[section].map(([id, label]) => ({ id, label, done: false }));
  return { kickoff: build("kickoff"), clientOwes: build("clientOwes"), dod: build("dod"), handover: build("handover"), close: build("close") };
}

/** Fills every missing section with its defaults. A stored non-object (e.g. `[]`) counts as empty. */
export function seedChecklists(current: unknown): FullChecklists {
  const stored = current && typeof current === "object" && !Array.isArray(current) ? (current as ProjectChecklists) : {};
  const defaults = defaultChecklists();
  return Object.fromEntries(
    CHECKLIST_SECTIONS.map((section) => [section, Array.isArray(stored[section]) ? stored[section] : defaults[section]]),
  ) as FullChecklists;
}

export const isChecklistEmpty = (current: unknown) =>
  !current || typeof current !== "object" || Array.isArray(current) || Object.keys(current).length === 0;

const SECRET_PREFIXES = /(-----BEGIN|\bsk-[a-z0-9]|\bghp_|\bgho_|\bxox[abp]-|\bAKIA[0-9A-Z]{8}|\bAIza[0-9A-Za-z_-]{10})/i;

/**
 * Handover items record where something lives, never the secret itself. Flags obvious keys and
 * long random-looking tokens; links and ordinary phrases pass.
 */
export function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (SECRET_PREFIXES.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return false;
  // "password: x" is a secret; "1Password: Acme" names a password manager.
  if (/(^|[^0-9a-z])pass(word)?\s*[:=]/i.test(trimmed)) return true;
  return trimmed.split(/\s+/).some((token) => token.length >= 20 && /\d/.test(token) && /[a-z]/i.test(token) && !/^https?:/i.test(token));
}

const SECRET_MESSAGE = "Never store passwords or keys here. Record the password-manager entry name or a link instead.";

export const checklistItemInput = z
  .object({
    id: z.string().trim().min(1).max(40),
    label: text(200).min(1, "Describe the item"),
    done: z.boolean().default(false),
    due: isoDate.or(z.literal("")).optional(),
    ref: text(300).optional(),
  })
  .refine((item) => !looksLikeSecret(item.label) && !looksLikeSecret(item.ref ?? ""), { message: SECRET_MESSAGE, path: ["ref"] });

export const checklistPatchInput = z.object({
  section: z.enum(CHECKLIST_SECTIONS),
  items: z.array(checklistItemInput).max(60),
});

// ---------------------------------------------------------------- kickoff gate

export type GateResult = { ok: boolean; missing: string[] };

/** The Planning → Active move needs a signed SOW and a deposit ticked, or any payment received. */
export const gateApplies = (from: Project["status"] | null, to: Project["status"]) => to === "Active" && (from === null || from === "Planning");

export function kickoffGate(checklists: unknown, hasPayment: boolean): GateResult {
  if (hasPayment) return { ok: true, missing: [] };
  const kickoff = seedChecklists(checklists).kickoff;
  const missing = [GATE_ITEMS.sow, GATE_ITEMS.deposit]
    .filter((id) => !kickoff.some((item) => item.id === id && item.done))
    .map((id) => DEFAULT_ITEMS.kickoff.find(([key]) => key === id)?.[1] ?? id);
  return { ok: missing.length === 0, missing };
}

/** Roles without the money areas never see or change amounts, nor the currency they are in: keep the stored ones. */
export function keepMoneyFields(previous: Pick<Project, "budgetInr" | "milestones" | "currency">, next: ProjectInput): ProjectInput {
  const stored = new Map(previous.milestones.map((m) => [m.id, m.amountInr]));
  return { ...next, currency: previous.currency, budgetInr: previous.budgetInr, milestones: next.milestones.map((m) => ({ ...m, amountInr: stored.get(m.id) ?? 0 })) };
}

// ---------------------------------------------------------------- change requests

export const CHANGE_STATUSES = ["Draft", "Sent", "Approved", "Rejected", "Withdrawn"] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export type ChangeRequest = {
  id: number;
  projectId: number;
  title: string;
  description: string;
  extraDays: number;
  currency: BillingCurrency;
  amount: number;
  status: ChangeStatus;
  sentAt: string;
  decidedAt: string;
  decidedByName: string;
  decidedIpHash: string;
  decisionNote: string;
  milestoneId: string;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
};

export const changeRequestInput = z.object({
  title: text(160).min(2, "Name the change"),
  description: text(4000).default(""),
  extraDays: z.coerce.number().int().min(0).max(365).default(0),
  amount: amount.default(0),
});

export const changeRequestPatchInput = z.object({
  title: text(160).min(2).optional(),
  description: text(4000).optional(),
  extraDays: z.coerce.number().int().min(0).max(365).optional(),
  amount: amount.optional(),
  status: z.enum(CHANGE_STATUSES).optional(),
  decidedByName: text(100).optional(),
  note: text(1000).optional(),
});

const NEXT: Record<ChangeStatus, ReadonlyArray<ChangeStatus>> = {
  Draft: ["Sent", "Withdrawn", "Approved", "Rejected"],
  Sent: ["Approved", "Rejected", "Withdrawn"],
  Approved: [],
  Rejected: [],
  Withdrawn: [],
};

/** Why a status move is refused, or null. Draft → Approved/Rejected is a decision recorded from email. */
export function changeTransitionError(from: ChangeStatus, to: ChangeStatus): string | null {
  if (from === to) return null;
  return NEXT[from].includes(to) ? null : `A ${from.toLowerCase()} change request cannot become ${to}.`;
}

export const changeMilestoneId = (changeId: number) => `cr-${changeId}`;

export function addDays(isoDay: string, days: number): string {
  const base = Date.parse(`${isoDay}T00:00:00Z`);
  if (!Number.isFinite(base)) return isoDay;
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

export type AppliedChange = Pick<Project, "milestones" | "budgetInr" | "dueDate"> & { milestoneId: string; applied: boolean };

/**
 * Approval adds a "Change: …" milestone, raises the budget and moves the due date by the extra
 * days. Idempotent: the milestone id is derived from the change id, so a replay changes nothing.
 */
export function applyChangeRequest(
  project: Pick<Project, "milestones" | "budgetInr" | "dueDate">,
  change: Pick<ChangeRequest, "id" | "title" | "extraDays" | "amount">,
): AppliedChange {
  const milestoneId = changeMilestoneId(change.id);
  const unchanged = { milestones: project.milestones, budgetInr: project.budgetInr, dueDate: project.dueDate, milestoneId };
  if (project.milestones.some((m) => m.id === milestoneId)) return { ...unchanged, applied: false };
  if (project.milestones.length >= MAX_MILESTONES) throw new Error(`A project holds at most ${MAX_MILESTONES} milestones. Merge some first.`);
  const dueDate = project.dueDate ? addDays(project.dueDate, change.extraDays) : "";
  const milestone: Milestone = { id: milestoneId, title: `Change: ${change.title}`.slice(0, 160), dueDate, status: "Pending", amountInr: change.amount };
  return { milestones: [...project.milestones, milestone], budgetInr: project.budgetInr + change.amount, dueDate, milestoneId, applied: true };
}

export const portalDecisionInput = z.object({
  decision: z.enum(["Approved", "Rejected"]),
  name: text(100).min(2, "Type your name to confirm"),
  note: text(1000).default(""),
});

// ---------------------------------------------------------------- milestone sign-off

export type MilestoneApproval = {
  id: number;
  projectId: number;
  milestoneId: string;
  approvedByName: string;
  via: "portal" | "recorded";
  note: string;
  at: string;
};

export const portalMilestoneInput = z.object({ name: text(100).min(2, "Type your name to confirm") });
export const recordedApprovalInput = z.object({ approvedByName: text(100).min(2, "Who approved it?"), note: text(1000).default("") });

/** The client signs off milestones marked Done that nobody has approved yet. */
export const canSignOff = (milestone: Pick<Milestone, "status">, approved: boolean) => milestone.status === "Done" && !approved;

// ---------------------------------------------------------------- time

export type TimeEntry = {
  id: number;
  projectId: number;
  userId: number;
  userName: string;
  date: string;
  minutes: number;
  note: string;
  taskId: number | null;
  changeRequestId: number | null;
  createdAt: string;
};

export const timeEntryInput = z.object({
  date: isoDate,
  minutes: z.coerce.number().int().min(1, "Log at least a minute").max(1440, "One entry covers one day at most"),
  note: text(400).default(""),
  taskId: ref,
  changeRequestId: ref,
});

export const deliverySettingsInput = z.object({ ownerHourlyCostInr: z.coerce.number().min(0).max(100_000).default(0) });
export type DeliverySettings = z.infer<typeof deliverySettingsInput>;

// ---------------------------------------------------------------- money strip

export type ProjectMoneyInput = {
  currency: BillingCurrency;
  /** INR per unit of `currency`; 0 when the rate is not set. */
  fxToInr: number;
  budget: number;
  approvedChanges: number;
  invoiced: number;
  collected: number;
  expensesInr: number;
  minutes: number;
  estimatedHours: number;
  hourlyCostInr: number;
};

export type ProjectMoney = {
  currency: BillingCurrency;
  contractValue: number;
  approvedChanges: number;
  totalValue: number;
  invoiced: number;
  collected: number;
  outstanding: number;
  expensesInr: number;
  hours: number;
  estimatedHours: number;
  /** Hours used as a share of the estimate; null without an estimate. */
  hoursUsedPct: number | null;
  internalCostInr: number;
  /** INR figures are null when a foreign project has no exchange rate set. */
  totalValueInr: number | null;
  marginInr: number | null;
  marginPct: number | null;
  effectiveRateInr: number | null;
  missingRate: boolean;
  missingHourlyCost: boolean;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function projectMoney(input: ProjectMoneyInput): ProjectMoney {
  const totalValue = input.budget + input.approvedChanges;
  const hours = round2(input.minutes / 60);
  const internalCostInr = round2(hours * input.hourlyCostInr);
  const missingRate = input.fxToInr <= 0;
  const totalValueInr = missingRate ? null : round2(totalValue * input.fxToInr);
  const marginInr = totalValueInr === null ? null : round2(totalValueInr - input.expensesInr - internalCostInr);
  return {
    currency: input.currency,
    contractValue: input.budget,
    approvedChanges: input.approvedChanges,
    totalValue,
    invoiced: round2(input.invoiced),
    collected: round2(input.collected),
    outstanding: round2(Math.max(0, input.invoiced - input.collected)),
    expensesInr: input.expensesInr,
    hours,
    estimatedHours: input.estimatedHours,
    hoursUsedPct: input.estimatedHours > 0 ? Math.round((hours / input.estimatedHours) * 100) : null,
    internalCostInr,
    totalValueInr,
    marginInr,
    marginPct: marginInr === null || !totalValueInr ? null : Math.round((marginInr / totalValueInr) * 1000) / 10,
    effectiveRateInr: totalValueInr === null || hours === 0 ? null : round2((totalValueInr - input.expensesInr) / hours),
    missingRate,
    missingHourlyCost: input.hourlyCostInr <= 0,
  };
}

// ---------------------------------------------------------------- flags and alerts

export function daysBetween(fromDay: string, toDay: string): number {
  const from = Date.parse(`${fromDay.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${toDay.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(from) && Number.isFinite(to) ? Math.round((to - from) / 86_400_000) : 0;
}

/**
 * Days since the client last saw an update, for Active and Review projects; null otherwise.
 * Without any client-visible update the clock starts at the start date (or creation).
 */
export function silentDays(project: Pick<Project, "status" | "updates" | "startDate" | "createdAt">, today: string): number | null {
  if (project.status !== "Active" && project.status !== "Review") return null;
  const visible = project.updates.filter((u) => u.visibleToClient && u.date).map((u) => u.date);
  const last = visible.sort().at(-1) ?? (project.startDate || project.createdAt.slice(0, 10));
  return last ? Math.max(0, daysBetween(last, today)) : null;
}

export const isSilent = (days: number | null) => days !== null && days >= SILENT_AFTER_DAYS;

/** ISO 8601 week, e.g. "2026-W52", so a silent-project alert fires once a week. */
export function isoWeek(isoDay: string): string {
  const date = new Date(`${isoDay.slice(0, 10)}T00:00:00Z`);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Open "client owes us" items; overdue ones have a due date before today. */
export const openOwed = (checklists: unknown) => seedChecklists(checklists).clientOwes.filter((item) => !item.done);
export const overdueOwed = (checklists: unknown, today: string) => openOwed(checklists).filter((item) => Boolean(item.due) && (item.due ?? "") < today);

/** True when any outstanding invoice of the client is 15 or more days past its due date. */
export function pauseForOverdue(outstandingDueDates: string[], today: string, days = PAUSE_AFTER_DAYS): boolean {
  return outstandingDueDates.some((due) => Boolean(due) && daysBetween(due, today) >= days);
}

export type ProjectFlags = { projectId: number; silentDays: number | null; waitingOnClient: boolean; clientOwesOverdue: boolean; pauseForOverdue: boolean };

// ---------------------------------------------------------------- documents and portal

export const documentInputV2 = documentInput.extend({ visibleInPortal: z.boolean().default(false), projectId: ref });
export const documentPatchInput = documentInputV2.partial();
export type ClientDocumentV2 = ClientDocument & { visibleInPortal: boolean; projectId: number | null };

/** Account stages with no client portal: a target or a partner is not a client. */
export const PORTAL_HIDDEN_STAGES: ReadonlyArray<string> = ["Target", "Partner"];

export type PortalApproval = Pick<MilestoneApproval, "milestoneId" | "approvedByName" | "via" | "at">;
export type PortalProjectV2 = PortalView["projects"][number] & { currency: BillingCurrency; approvals: PortalApproval[] };
export type PortalViewV2 = Omit<PortalView, "projects"> & { projects: PortalProjectV2[] };

export type PortalChange = Pick<
  ChangeRequest,
  "id" | "projectId" | "title" | "description" | "extraDays" | "currency" | "amount" | "status" | "sentAt" | "decidedAt" | "decidedByName"
> & { projectName: string };
export type PortalDocument = Pick<ClientDocumentV2, "id" | "title" | "kind" | "url" | "docDate" | "projectId">;
export type PortalOwed = { projectId: number; projectName: string; id: string; label: string; due: string; overdue: boolean };
