import { z } from "zod";

// Running the company: hiring, people (HR) and marketing campaigns. Shared by server and admin UI.

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalDate = isoDate.or(z.literal(""));
const rupees = z.coerce.number().int().min(0).max(1_000_000_000);
const email = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
const optionalEmail = email.or(z.literal("")).default("");
const url = z.string().trim().max(500).refine((value) => value === "" || /^https?:\/\//.test(value), "Start the link with https://");

type Stamped = { id: number; createdAt: string; updatedAt: string };

/** A checklist item used for onboarding and offboarding. */
export const checkItem = z.object({ label: text(160).min(1), done: z.boolean().default(false) });
export type CheckItem = z.infer<typeof checkItem>;

// ---- Hiring ----

export const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Intern", "Contractor", "Freelancer"] as const;
export const WORK_MODES = ["Remote", "On-site", "Hybrid"] as const;
export const OPENING_STATUSES = ["Draft", "Open", "Paused", "Closed"] as const;

export const openingInput = z.object({
  title: text(120).min(2, "Add a role title"),
  team: text(80).default(""),
  type: z.enum(EMPLOYMENT_TYPES).default("Full-time"),
  mode: z.enum(WORK_MODES).default("Remote"),
  location: text(120).default(""),
  status: z.enum(OPENING_STATUSES).default("Open"),
  salaryMinInr: rupees.default(0),
  salaryMaxInr: rupees.default(0),
  headcount: z.coerce.number().int().min(1).max(100).default(1),
  description: text(5000).default(""),
  hiringManager: z.coerce.number().int().positive().nullable().default(null),
});
export type Opening = z.infer<typeof openingInput> & Stamped;

export const CANDIDATE_STAGES = ["Applied", "Screening", "Interview", "Assignment", "Offer", "Hired", "Rejected"] as const;
export type CandidateStage = (typeof CANDIDATE_STAGES)[number];
export const OPEN_CANDIDATE_STAGES: ReadonlyArray<CandidateStage> = ["Applied", "Screening", "Interview", "Assignment", "Offer"];
export const CANDIDATE_SOURCES = ["LinkedIn", "Naukri", "Internshala", "Referral", "Website", "AngelList / Wellfound", "Campus", "Cold outreach", "Other"] as const;

export const candidateInput = z.object({
  openingId: z.coerce.number().int().positive().nullable().default(null),
  name: text(120).min(2, "Name is required"),
  email: optionalEmail,
  phone: text(30).default(""),
  source: z.enum(CANDIDATE_SOURCES).default("Other"),
  stage: z.enum(CANDIDATE_STAGES).default("Applied"),
  rating: z.coerce.number().int().min(0).max(5).default(0),
  resumeUrl: url.default(""),
  linkedinUrl: url.default(""),
  expectedSalaryInr: rupees.default(0),
  noticeDays: z.coerce.number().int().min(0).max(365).default(0),
  nextStep: text(200).default(""),
  nextStepDate: optionalDate.default(""),
  rejectReason: text(300).default(""),
  notes: text(5000).default(""),
});
export type Candidate = z.infer<typeof candidateInput> & Stamped;

// ---- People (HR) ----

export const PERSON_STATUSES = ["Onboarding", "Active", "On notice", "Exited"] as const;
export type PersonStatus = (typeof PERSON_STATUSES)[number];
export const EXIT_TYPES = ["", "Resigned", "Let go", "Contract ended", "Internship ended", "Other"] as const;

export const DEFAULT_ONBOARDING: CheckItem[] = [
  { label: "Offer letter signed", done: false },
  { label: "ID, PAN and bank details collected", done: false },
  { label: "NDA / IP agreement signed", done: false },
  { label: "Email and tool accounts created", done: false },
  { label: "Cubic OS login added (if needed)", done: false },
  { label: "Laptop / equipment handed over", done: false },
  { label: "First-week plan shared", done: false },
];

export const DEFAULT_OFFBOARDING: CheckItem[] = [
  { label: "Exit conversation held and documented", done: false },
  { label: "Handover of work and credentials", done: false },
  { label: "Cubic OS login deactivated", done: false },
  { label: "Email, GitHub, Vercel and tool access revoked", done: false },
  { label: "Equipment returned", done: false },
  { label: "Final settlement paid", done: false },
  { label: "Relieving / experience letter issued", done: false },
];

export const personInput = z.object({
  name: text(120).min(2, "Name is required"),
  title: text(120).default(""),
  department: text(80).default(""),
  type: z.enum(EMPLOYMENT_TYPES).default("Full-time"),
  status: z.enum(PERSON_STATUSES).default("Onboarding"),
  email: optionalEmail,
  phone: text(30).default(""),
  location: text(120).default(""),
  startDate: optionalDate.default(""),
  endDate: optionalDate.default(""),
  monthlyPayInr: rupees.default(0),
  managerId: z.coerce.number().int().positive().nullable().default(null),
  userId: z.coerce.number().int().positive().nullable().default(null),
  candidateId: z.coerce.number().int().positive().nullable().default(null),
  onboarding: z.array(checkItem).max(40).default(DEFAULT_ONBOARDING),
  offboarding: z.array(checkItem).max(40).default([]),
  exitType: z.enum(EXIT_TYPES).default(""),
  exitReason: text(1000).default(""),
  notes: text(5000).default(""),
});
export type Person = z.infer<typeof personInput> & Stamped;

/** Who counts toward headcount and payroll this month. */
export const isOnPayroll = (person: Pick<Person, "status">) => person.status !== "Exited";

// ---- Campaigns ----

export const CAMPAIGN_CHANNELS = [
  "LinkedIn",
  "Instagram",
  "Google Ads",
  "Meta Ads",
  "Email",
  "WhatsApp",
  "Cold outreach",
  "SEO / content",
  "Referral",
  "Event",
  "Other",
] as const;
export const CAMPAIGN_STATUSES = ["Planned", "Live", "Paused", "Done"] as const;
export const CAMPAIGN_SITES = ["CubicTech", "Portfolio", "Both", "Offline"] as const;

/** The code used in utm_campaign links, so leads can be matched back to a campaign. */
const utmCode = z
  .string()
  .trim()
  .toLowerCase()
  .max(60)
  .regex(/^[a-z0-9_-]*$/, "Use lowercase letters, numbers, - and _ only");

export const campaignInput = z.object({
  name: text(120).min(2, "Name the campaign"),
  channel: z.enum(CAMPAIGN_CHANNELS).default("LinkedIn"),
  site: z.enum(CAMPAIGN_SITES).default("CubicTech"),
  status: z.enum(CAMPAIGN_STATUSES).default("Planned"),
  goal: text(300).default(""),
  audience: text(300).default(""),
  utmCampaign: utmCode.default(""),
  startDate: optionalDate.default(""),
  endDate: optionalDate.default(""),
  budgetInr: rupees.default(0),
  spentInr: rupees.default(0),
  reach: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  clicks: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  ownerId: z.coerce.number().int().positive().nullable().default(null),
  notes: text(5000).default(""),
});
export type Campaign = z.infer<typeof campaignInput> & Stamped;

/** A campaign with the leads and won revenue traced to it through its utm_campaign code. */
export type CampaignWithResults = Campaign & { leads: number; dealsWon: number; revenueInr: number };

/** Builds the tracked link for a campaign landing page. */
export function campaignLink(baseUrl: string, campaign: Pick<Campaign, "utmCampaign" | "channel">): string {
  if (!campaign.utmCampaign) return baseUrl;
  const source = campaign.channel.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}utm_source=${source}&utm_medium=campaign&utm_campaign=${campaign.utmCampaign}`;
}
