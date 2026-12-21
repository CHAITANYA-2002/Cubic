import { Hono } from "hono";
import { can, seesEverything, type Area } from "../../shared/team";
import { invoiceTotals, type Invoice } from "../../shared/os";
import {
  documentInput,
  dueRules,
  monthOf,
  recurringInput,
  shiftDueDate,
  type ActivityFeed,
  type ActivityItem,
  type ClientDocument,
  type RecurringRule,
  type SearchHit,
} from "../../shared/extras";
import type { AppEnv } from "../env";
import type { D1Database } from "../db/d1";
import type { UserRow } from "../db/tables";
import { invoices } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "./activity";
import { assertClientExists, now, required } from "./records";

export const extrasRoutes = new Hono<AppEnv>();

const today = () => new Date().toISOString().slice(0, 10);
const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
type Row = Record<string, unknown>;
const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Sales and delivery only see records assigned to them or unassigned. */
function scope(user: UserRow, column = "assigned_to"): { sql: string; params: unknown[] } {
  return seesEverything(user.role) ? { sql: "", params: [] } : { sql: ` AND (${column} IS NULL OR ${column} = ?)`, params: [user.id] };
}

async function all(db: D1Database, sql: string, params: unknown[]): Promise<Row[]> {
  return (await db.prepare(sql).bind(...params).all<Row>()).results ?? [];
}

// ---------------------------------------------------------------- search

const SEARCHES: Array<{ area: Area; kind: SearchHit["kind"]; scoped?: string; sql: string; map: (row: Row) => Omit<SearchHit, "kind"> }> = [
  {
    area: "leads",
    kind: "lead",
    scoped: "assigned_to",
    sql: "SELECT id, name, company, email, status FROM leads WHERE (name LIKE ?1 OR email LIKE ?1 OR company LIKE ?1 OR phone LIKE ?1 OR message LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.name), detail: [r.company, r.email, r.status].map(str).filter(Boolean).join(" · "), href: "/admin/leads" }),
  },
  {
    area: "pipeline",
    kind: "deal",
    scoped: "assigned_to",
    sql: "SELECT id, title, company, stage, value_inr FROM deals WHERE (title LIKE ?1 OR company LIKE ?1 OR contact_name LIKE ?1 OR email LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.title), detail: `${str(r.stage)} · ${rupees(Number(r.value_inr))}${r.company ? ` · ${str(r.company)}` : ""}`, href: "/admin/pipeline" }),
  },
  {
    area: "clients",
    kind: "client",
    sql: "SELECT id, name, company, email FROM clients WHERE (name LIKE ?1 OR company LIKE ?1 OR email LIKE ?1 OR phone LIKE ?1 OR gstin LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.name), detail: [r.company, r.email].map(str).filter(Boolean).join(" · "), href: "/admin/clients" }),
  },
  {
    area: "projects",
    kind: "project",
    sql: "SELECT id, name, status, service FROM projects WHERE (name LIKE ?1 OR service LIKE ?1 OR notes LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.name), detail: [r.status, r.service].map(str).filter(Boolean).join(" · "), href: "/admin/projects" }),
  },
  {
    area: "invoices",
    kind: "invoice",
    sql: "SELECT i.id, i.number, i.kind, i.status, c.name AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id WHERE (i.number LIKE ?1 OR c.name LIKE ?1 OR i.notes LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.number) || `Draft ${str(r.kind)}`, detail: [r.client, r.status].map(str).filter(Boolean).join(" · "), href: "/admin/invoices" }),
  },
  {
    area: "people",
    kind: "person",
    sql: "SELECT id, name, title, status FROM people WHERE (name LIKE ?1 OR title LIKE ?1 OR email LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.name), detail: [r.title, r.status].map(str).filter(Boolean).join(" · "), href: "/admin/people" }),
  },
  {
    area: "tasks",
    kind: "task",
    scoped: "assigned_to",
    sql: "SELECT id, title, due_date, done FROM tasks WHERE (title LIKE ?1 OR notes LIKE ?1 OR entity_label LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.title), detail: `${r.done ? "Done" : "Open"}${r.due_date ? ` · due ${str(r.due_date)}` : ""}`, href: "/admin/tasks" }),
  },
];

extrasRoutes.get("/api/os/search", async (c) => {
  const user = c.get("user");
  const q = (c.req.query("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return c.json({ hits: [] as SearchHit[] });
  const like = `%${q.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`;
  const groups = await Promise.all(
    SEARCHES.filter((s) => can(user.role, s.area)).map(async (s) => {
      const scoped = s.scoped ? scope(user, s.scoped) : { sql: "", params: [] };
      // ?1 is the pattern; any scope parameter follows it as ?2.
      const sql = `${s.sql.replace(/LIKE \?1/g, "LIKE ?1 ESCAPE '\\'")}${scoped.sql.replace("?", "?2")} ORDER BY 1 DESC LIMIT 6`;
      const rows = await all(c.env.DB, sql, [like, ...scoped.params]);
      return rows.map((row) => ({ kind: s.kind, ...s.map(row) }));
    }),
  );
  return c.json({ hits: groups.flat().slice(0, 30) });
});

// ---------------------------------------------------------------- activity feed

extrasRoutes.get("/api/os/activity", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const stamp = new Date().toISOString();
  const day = today();
  const sinceParam = c.req.query("since") ?? "";
  // Default and floor: the last 7 days, so a fresh desktop app does not get months of alerts.
  const floor = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const since = /^\d{4}-\d{2}-\d{2}T/.test(sinceParam) && sinceParam > floor ? sinceParam : floor;
  const items: ActivityItem[] = [];

  if (can(user.role, "leads")) {
    const s = scope(user);
    const rows = await all(db, `SELECT id, name, company, source, service, created_at FROM leads WHERE created_at > ?${s.sql.replace("?", "?")} ORDER BY created_at DESC LIMIT 50`, [since, ...s.params]);
    rows.forEach((r) =>
      items.push({
        key: `lead-${str(r.id)}`,
        kind: "lead",
        title: `New lead: ${str(r.name)}`,
        detail: [r.company, r.service, r.source].map(str).filter(Boolean).join(" · "),
        at: str(r.created_at),
        href: "/admin/leads",
      }),
    );
  }

  if (can(user.role, "calls")) {
    const s = seesEverything(user.role) ? { sql: "", params: [] as unknown[] } : { sql: " AND host_id = ?", params: [user.id] as unknown[] };
    const rows = await all(db, `SELECT id, name, company, start_at, created_at FROM bookings WHERE created_at > ? AND status != 'Cancelled'${s.sql} ORDER BY created_at DESC LIMIT 50`, [since, ...s.params]);
    rows.forEach((r) =>
      items.push({
        key: `call-${str(r.id)}`,
        kind: "call",
        title: `Call booked: ${str(r.name)}`,
        detail: `${new Date(str(r.start_at)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST${r.company ? ` · ${str(r.company)}` : ""}`,
        at: str(r.created_at),
        href: "/admin/calls",
      }),
    );
  }

  if (can(user.role, "chats")) {
    const rows = await all(db, "SELECT id, page, message_count, created_at FROM chats WHERE created_at > ? AND lead_id IS NOT NULL ORDER BY created_at DESC LIMIT 20", [since]);
    rows.forEach((r) =>
      items.push({ key: `chat-${str(r.id)}`, kind: "chat", title: "Chatbot visitor left details", detail: `${str(r.message_count)} messages${r.page ? ` · ${str(r.page)}` : ""}`, at: str(r.created_at), href: "/admin/chats" }),
    );
  }

  if (can(user.role, "invoices")) {
    const paid = await all(
      db,
      "SELECT i.*, c.name AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id WHERE i.kind = 'invoice' AND i.status = 'Paid' AND i.updated_at > ? ORDER BY i.updated_at DESC LIMIT 20",
      [since],
    );
    paid.forEach((r) => {
      const inv = invoices.fromRow(r);
      items.push({ key: `paid-${inv.id}`, kind: "invoice-paid", title: `Paid: ${inv.number || "invoice"}`, detail: `${str(r.client)} · ${rupees(invoiceTotals(inv).total)}`, at: str(r.updated_at), href: "/admin/invoices" });
    });
    const overdue = await all(
      db,
      "SELECT i.*, c.name AS client FROM invoices i LEFT JOIN clients c ON c.id = i.client_id WHERE i.kind = 'invoice' AND i.status = 'Sent' AND i.due_date != '' AND i.due_date < ? ORDER BY i.due_date LIMIT 20",
      [day],
    );
    overdue.forEach((r) => {
      const inv = invoices.fromRow(r);
      // Keyed by day so an overdue invoice is announced once per day, not once per poll.
      items.push({ key: `overdue-${inv.id}-${day}`, kind: "invoice-overdue", title: `Overdue: ${inv.number}`, detail: `${str(r.client)} · ${rupees(invoiceTotals(inv).total)} · due ${inv.dueDate}`, at: `${day}T03:30:00.000Z`, href: "/admin/invoices" });
    });
  }

  if (can(user.role, "tasks")) {
    const rows = await all(db, "SELECT id, title, due_date, entity_label FROM tasks WHERE done = 0 AND due_date != '' AND due_date <= ? AND (assigned_to IS NULL OR assigned_to = ?) ORDER BY due_date LIMIT 20", [day, user.id]);
    rows.forEach((r) =>
      items.push({
        key: `task-${str(r.id)}-${day}`,
        kind: "task-due",
        title: `${str(r.due_date) < day ? "Overdue" : "Due today"}: ${str(r.title)}`,
        detail: str(r.entity_label),
        at: `${day}T03:30:00.000Z`,
        href: "/admin/tasks",
      }),
    );
  }

  items.sort((a, b) => (a.at < b.at ? 1 : -1));
  const feed: ActivityFeed = { now: stamp, items: items.slice(0, 100) };
  return c.json(feed);
});

// ---------------------------------------------------------------- client documents

const docFromRow = (r: Row): ClientDocument => ({
  id: Number(r.id),
  clientId: Number(r.client_id),
  title: str(r.title),
  kind: str(r.kind) as ClientDocument["kind"],
  url: str(r.url),
  docDate: str(r.doc_date),
  createdAt: str(r.created_at),
});

extrasRoutes.get("/api/os/clients/:id/documents", async (c) => {
  const id = parseId(c);
  const rows = await all(c.env.DB, "SELECT * FROM client_documents WHERE client_id = ? ORDER BY doc_date DESC, id DESC", [id]);
  return c.json(rows.map(docFromRow));
});

extrasRoutes.post("/api/os/clients/:id/documents", async (c) => {
  const db = c.env.DB;
  const clientId = parseId(c);
  await assertClientExists(db, clientId);
  const input = documentInput.parse(await readJson(c));
  const row = await db
    .prepare("INSERT INTO client_documents (client_id, title, kind, url, doc_date, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *")
    .bind(clientId, input.title, input.kind, input.url, input.docDate, now())
    .first<Row>();
  return c.json(docFromRow(required(row)), 201);
});

extrasRoutes.delete("/api/os/clients/:id/documents/:docId", async (c) => {
  const clientId = parseId(c);
  const docId = Number(c.req.param("docId"));
  if (!Number.isInteger(docId) || docId <= 0) throw new HttpError(400, "Bad document id");
  const result = await c.env.DB.prepare("DELETE FROM client_documents WHERE id = ? AND client_id = ?").bind(docId, clientId).run();
  if (result.meta.changes === 0) throw new HttpError(404, "Not found");
  return c.body(null, 204);
});

// ---------------------------------------------------------------- recurring invoices

const ruleFromRow = (r: Row): RecurringRule => ({
  invoiceId: Number(r.invoice_id),
  dayOfMonth: Number(r.day_of_month),
  lastMonth: str(r.last_month),
  active: Boolean(r.active),
});

extrasRoutes.get("/api/os/invoices/recurring", async (c) => {
  const rows = await all(c.env.DB, "SELECT * FROM recurring_invoices", []);
  return c.json(rows.map(ruleFromRow));
});

/** Turn monthly repetition on or off for an invoice. The invoice itself becomes the template. */
extrasRoutes.put("/api/os/invoices/:id/recurring", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const invoice = required(await invoices.byId(db, id));
  if (invoice.kind !== "invoice") throw new HttpError(400, "Only invoices can repeat, not quotes.");
  const input = recurringInput.parse(await readJson(c));
  // This month's copy is the template itself, so the first automatic draft is next month.
  await db
    .prepare(
      `INSERT INTO recurring_invoices (invoice_id, day_of_month, last_month, active, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(invoice_id) DO UPDATE SET day_of_month = ?2, active = ?4`,
    )
    .bind(id, input.dayOfMonth, monthOf(invoice.issueDate || today()), input.active ? 1 : 0, now())
    .run();
  const row = await db.prepare("SELECT * FROM recurring_invoices WHERE invoice_id = ?").bind(id).first<Row>();
  return c.json(ruleFromRow(required(row)));
});

/** Issue this month's drafts for every due rule. Safe to call often: each rule issues once a month. */
export async function runRecurring(db: D1Database, day = today()): Promise<Invoice[]> {
  const rules = (await all(db, "SELECT * FROM recurring_invoices WHERE active = 1", [])).map(ruleFromRow);
  const created: Invoice[] = [];
  for (const rule of dueRules(rules, day)) {
    const template = await invoices.byId(db, rule.invoiceId);
    if (!template) continue;
    // Claim the month first so two concurrent calls cannot both issue a copy.
    const claim = await db
      .prepare("UPDATE recurring_invoices SET last_month = ? WHERE invoice_id = ? AND last_month != ?")
      .bind(monthOf(day), rule.invoiceId, monthOf(day))
      .run();
    if (claim.meta.changes === 0) continue;
    const stamp = now();
    const draft: Omit<Invoice, "id"> = {
      ...template,
      number: "",
      issueDate: day,
      dueDate: shiftDueDate(template.issueDate, template.dueDate, day),
      status: "Draft",
      paidDate: "",
      notes: template.notes,
      createdAt: stamp,
      updatedAt: stamp,
    };
    const { id: _id, ...row } = draft as Invoice;
    const [inserted] = await db.batch([invoices.insert(db, row), ...logActivity(db, "invoice", `Monthly draft created from ${template.number || "invoice"}`)]);
    const saved = invoices.firstRow(inserted);
    if (saved) created.push(saved);
  }
  return created;
}

extrasRoutes.post("/api/os/invoices/recurring/run", async (c) => {
  const created = await runRecurring(c.env.DB);
  return c.json({ created: created.length });
});
