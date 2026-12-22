// CSV parsing and header mapping for the Outreach import (targets, leads, deals). Pure functions:
// the browser parses and maps the file, the server validates the mapped rows again with zod.

export const IMPORT_KINDS = ["targets", "leads", "deals"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

/** The fields each import kind understands, in display order. */
export const IMPORT_FIELDS: Record<ImportKind, readonly string[]> = {
  targets: [
    "company", "website", "industry", "size", "city", "country", "buyerName", "buyerRole", "linkedin", "email", "phone",
    "observedTrigger", "wedgeService", "warmth", "researchedOn", "status", "notes",
  ],
  leads: ["name", "email", "phone", "company", "service", "budget", "message", "source", "notes", "createdAt"],
  deals: [
    "title", "company", "contactName", "role", "email", "phone", "source", "service", "stage", "valueInr", "probability",
    "nextAction", "nextActionDate", "notes",
  ],
};

/** The most rows one import call accepts. Split bigger files. */
export const IMPORT_MAX_ROWS = 500;

/**
 * Header aliases, keyed by the normalised header (lowercase, letters and digits only). Covers the
 * headers of firm/targets.csv and firm/pipeline.csv plus common spreadsheet spellings.
 */
const ALIASES: Record<ImportKind, Record<string, string>> = {
  targets: {
    company: "company", companyname: "company", account: "company", organisation: "company", organization: "company",
    website: "website", url: "website", site: "website", domain: "website",
    industry: "industry", sector: "industry",
    size: "size", companysize: "size", employees: "size", headcount: "size",
    city: "city", location: "city",
    country: "country",
    buyername: "buyerName", contactname: "buyerName", name: "buyerName", contact: "buyerName", buyer: "buyerName",
    buyerrole: "buyerRole", role: "buyerRole", title: "buyerRole", jobtitle: "buyerRole",
    linkedin: "linkedin", linkedinurl: "linkedin",
    email: "email", emailaddress: "email",
    phone: "phone", mobile: "phone", whatsapp: "phone",
    observedtrigger: "observedTrigger", trigger: "observedTrigger",
    wedgeservice: "wedgeService", service: "wedgeService", wedge: "wedgeService",
    warmth: "warmth", score: "warmth",
    researchedon: "researchedOn", researched: "researchedOn", date: "researchedOn",
    status: "status", outreachstatus: "status",
    notes: "notes", note: "notes",
  },
  leads: {
    name: "name", fullname: "name", contactname: "name",
    email: "email", emailaddress: "email",
    phone: "phone", mobile: "phone", whatsapp: "phone",
    company: "company", companyname: "company",
    service: "service",
    budget: "budget",
    message: "message", enquiry: "message", inquiry: "message",
    source: "source", leadsource: "source",
    notes: "notes", note: "notes",
    createdat: "createdAt", date: "createdAt", submittedat: "createdAt", received: "createdAt",
  },
  deals: {
    title: "title", deal: "title", dealname: "title",
    company: "company", companyname: "company", account: "company",
    contactname: "contactName", contact: "contactName", name: "contactName",
    role: "role", jobtitle: "role",
    email: "email", emailaddress: "email",
    phone: "phone", mobile: "phone",
    source: "source",
    service: "service",
    stage: "stage",
    valueinr: "valueInr", value: "valueInr", amount: "valueInr", dealvalue: "valueInr",
    probability: "probability",
    nextaction: "nextAction",
    nextactiondate: "nextActionDate", followup: "nextActionDate",
    notes: "notes", note: "notes",
  },
};

const normaliseHeader = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * RFC 4180 parser: quoted fields with commas, escaped quotes ("") and line breaks, CRLF or LF line
 * endings, a leading UTF-8 BOM, and blank lines (including the trailing one) are dropped.
 */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      row = [...row, field];
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) rows.push([...row, field]);
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

/** For each CSV header, the import field it maps to, or "" to ignore the column. */
export function guessMapping(headers: readonly string[], kind: ImportKind): string[] {
  const aliases = ALIASES[kind];
  const used = new Set<string>();
  return headers.map((header) => {
    const field = aliases[normaliseHeader(header)] ?? "";
    if (!field || used.has(field)) return "";
    used.add(field);
    return field;
  });
}

/** Turns data rows into objects keyed by import field, using the mapping (one entry per column). */
export function applyMapping(rows: readonly string[][], mapping: readonly string[]): Array<Record<string, string>> {
  return rows.map((cells) =>
    Object.fromEntries(
      mapping.flatMap((field, index) => (field ? [[field, (cells[index] ?? "").trim()] as const] : [])),
    ),
  );
}

// ---------------------------------------------------------------- row normalisers
// Spreadsheet values are loose ("₹1,20,000", "contacted", "7/10", "22/12/2026"). These turn a
// mapped row into the shape the zod inputs expect; the zod inputs still have the final say.

type Raw = Readonly<Record<string, string | undefined>>;
const get = (row: Raw, key: string) => (row[key] ?? "").trim();

/** Case-insensitive match against a list; `fallback` when nothing matches. */
export function pickOption<T extends string>(value: string, options: readonly T[], fallback: T): T {
  const wanted = value.trim().toLowerCase();
  return options.find((option) => option.toLowerCase() === wanted) ?? fallback;
}

/** Leading whole number from "₹1,20,000" or "7/10"; "" when there is none. */
export function looseNumber(value: string): string {
  const match = value.replace(/[,\s₹$£€]/g, "").match(/^\d+(\.\d+)?/);
  return match ? String(Math.round(Number(match[0]))) : "";
}

/** YYYY-MM-DD from ISO dates, ISO timestamps or DD/MM/YYYY (Indian order); "" otherwise. */
export function looseDate(value: string): string {
  const text = value.trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!dmy) return "";
  const [, day, month, year] = dmy;
  const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || Number(month) > 12 ? "" : date;
}

const OUTREACH = ["Researched", "Contacted", "Replied", "Disqualified"] as const;

/** A targets.csv row, ready for targetInput (shared/outreach.ts). */
export function normaliseTargetRow(row: Raw): Record<string, unknown> {
  return {
    company: get(row, "company"),
    website: get(row, "website"),
    industry: get(row, "industry"),
    size: get(row, "size"),
    city: get(row, "city"),
    country: get(row, "country").toUpperCase() || "IN",
    buyerName: get(row, "buyerName"),
    buyerRole: get(row, "buyerRole"),
    linkedin: get(row, "linkedin"),
    email: get(row, "email").toLowerCase(),
    phone: get(row, "phone"),
    observedTrigger: get(row, "observedTrigger"),
    wedgeService: get(row, "wedgeService"),
    warmth: Math.min(10, Number(looseNumber(get(row, "warmth")) || 0)),
    researchedOn: looseDate(get(row, "researchedOn")),
    outreachStatus: pickOption(get(row, "status"), OUTREACH, "Researched"),
    notes: get(row, "notes"),
  };
}

/** A lead row, ready for manualLeadInput (shared/crm.ts). */
export function normaliseLeadRow(row: Raw, sources: readonly string[]): Record<string, unknown> {
  return {
    name: get(row, "name"),
    email: get(row, "email").toLowerCase(),
    phone: get(row, "phone"),
    company: get(row, "company"),
    service: get(row, "service"),
    budget: get(row, "budget"),
    message: [get(row, "message"), get(row, "notes")].filter(Boolean).join("\n\n"),
    source: pickOption(get(row, "source"), sources, "Other"),
  };
}

/**
 * pipeline.csv stages onto deal stages: Target and Contacted are still Leads, Replied is Qualified.
 * Won is refused ("won"): a won deal must go through Mark won so it gets its project.
 */
export function mapDealStage(value: string, stages: readonly string[]): string {
  const stage = value.trim().toLowerCase();
  if (stage === "won") return "won";
  if (stage === "" || stage === "target" || stage === "contacted") return "Lead";
  if (stage === "replied") return "Qualified";
  return pickOption(value, stages, "Lead");
}

/** A pipeline.csv row, ready for dealInput (shared/os.ts). */
export function normaliseDealRow(row: Raw, stages: readonly string[]): Record<string, unknown> {
  const company = get(row, "company");
  const service = get(row, "service");
  const role = get(row, "role");
  const notes = [role && `Role: ${role}`, get(row, "notes")].filter(Boolean).join("\n");
  const probability = looseNumber(get(row, "probability"));
  return {
    title: get(row, "title") || [company || get(row, "contactName"), service || "Enquiry"].filter(Boolean).join(" — "),
    company,
    contactName: get(row, "contactName"),
    email: get(row, "email").toLowerCase(),
    phone: get(row, "phone"),
    source: get(row, "source"),
    service,
    stage: mapDealStage(get(row, "stage"), stages),
    valueInr: looseNumber(get(row, "valueInr")) || "0",
    ...(probability ? { probability: Math.min(100, Number(probability)) } : {}),
    nextAction: get(row, "nextAction"),
    nextActionDate: looseDate(get(row, "nextActionDate")),
    notes,
  };
}

/** What an import (or its dry run) did. Row numbers are spreadsheet rows: the header is row 1. */
export type ImportResult = {
  kind: ImportKind;
  dryRun: boolean;
  create: number;
  skip: Array<{ row: number; reason: string }>;
  errors: Array<{ row: number; message: string }>;
};
