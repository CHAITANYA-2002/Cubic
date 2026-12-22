import { Hono } from "hono";
import {
  addDays,
  applies,
  complianceDue,
  complianceItemPatchInput,
  complianceProfileInput,
  daysBetween,
  dueDateForPeriod,
  filingInput,
  resolveProfile,
  type ComplianceCalendar,
  type ComplianceItemView,
  type ComplianceProfile,
  type FilingView,
} from "../../shared/care";
import type { D1Database } from "../db/d1";
import { loadDoc, saveDoc } from "../docs";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { loadSettings } from "../os/settings";
import { audit } from "../security/audit";
import { allRows, dateParam, found, nowIso, str, todayIst } from "./common";
import { complianceFilings, complianceItems } from "./tables";

/** Statutory calendar, profile and filing history: /api/os/compliance/* (area "compliance"). */
export const complianceRoutes = new Hono<AppEnv>();

const PROFILE_DOC = "compliance";
const MAX_SPAN_DAYS = 731;

async function storedProfile(db: D1Database) {
  return loadDoc(db, PROFILE_DOC, complianceProfileInput);
}

/** The firm's profile; GST registration follows Settings → GSTIN until the owner saves it here. */
export async function loadProfile(db: D1Database): Promise<ComplianceProfile> {
  const [stored, settings] = await Promise.all([storedProfile(db), loadSettings(db)]);
  return resolveProfile(stored, settings.gstin.trim() !== "");
}

export const loadItems = (db: D1Database) => complianceItems.all(db);
export const loadFilings = (db: D1Database) => complianceFilings.all(db);

complianceRoutes.get("/api/os/compliance/profile", async (c) => {
  const db = c.env.DB;
  const [profile, settings] = await Promise.all([loadProfile(db), loadSettings(db)]);
  return c.json({ profile, gstinSet: settings.gstin.trim() !== "" });
});

complianceRoutes.put("/api/os/compliance/profile", async (c) => {
  const db = c.env.DB;
  const before = await storedProfile(db);
  const input = complianceProfileInput.parse(await readJson(c));
  await saveDoc(db, PROFILE_DOC, input);
  await (await audit(c, { action: "settings.update", entity: "compliance_profile", before, after: input })).run();
  return c.json({ profile: await loadProfile(db) });
});

complianceRoutes.get("/api/os/compliance/items", async (c) => {
  const db = c.env.DB;
  const [items, profile] = await Promise.all([loadItems(db), loadProfile(db)]);
  const views: ComplianceItemView[] = items
    .map((item) => ({ ...item, applies: applies(item.appliesWhen, profile) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return c.json(views);
});

complianceRoutes.patch("/api/os/compliance/items/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  found(await complianceItems.byId(db, id), "Compliance item not found");
  const input = complianceItemPatchInput.parse(await readJson(c));
  const saved = complianceItems.firstRow(await complianceItems.update(db, id, { ...input, updatedAt: nowIso() }).run());
  const profile = await loadProfile(db);
  const item = found(saved, "Compliance item not found");
  return c.json({ ...item, applies: applies(item.appliesWhen, profile) });
});

/** Computed due list between `from` and `to` (default: 60 days back to 120 ahead), with filed status. */
complianceRoutes.get("/api/os/compliance/calendar", async (c) => {
  const db = c.env.DB;
  const today = todayIst();
  const from = dateParam(c.req.query("from"), addDays(today, -60));
  const requestedTo = dateParam(c.req.query("to"), addDays(today, 120));
  if (requestedTo < from) throw new HttpError(400, "`to` must be on or after `from`");
  const to = daysBetween(from, requestedTo) > MAX_SPAN_DAYS ? addDays(from, MAX_SPAN_DAYS) : requestedTo;
  const [items, filings, profile] = await Promise.all([loadItems(db), loadFilings(db), loadProfile(db)]);
  const calendar: ComplianceCalendar = { profile, from, to, due: complianceDue({ items, filings, profile, from, to }) };
  return c.json(calendar);
});

complianceRoutes.get("/api/os/compliance/filings", async (c) => {
  const rows = await allRows(
    c.env.DB,
    "SELECT f.*, i.name AS item_name FROM compliance_filings f JOIN compliance_items i ON i.id = f.item_id ORDER BY f.filed_on DESC, f.id DESC LIMIT 500",
  );
  const views: FilingView[] = rows.map((row) => ({ ...complianceFilings.fromRow(row), itemName: str(row.item_name) }));
  return c.json(views);
});

/** "Mark filed": the period must belong to the item's schedule; its due date is derived from it. */
complianceRoutes.post("/api/os/compliance/items/:id/filings", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const item = found(await complianceItems.byId(db, id), "Compliance item not found");
  const input = filingInput.parse(await readJson(c));
  const dueDate = dueDateForPeriod(item.schedule, input.period);
  if (!dueDate) throw new HttpError(400, "That period does not match this item's schedule");
  const row = { itemId: id, period: input.period, dueDate, filedOn: input.filedOn, reference: input.reference, filedBy: c.get("user").id, createdAt: nowIso() };
  const [inserted] = await db.batch([
    complianceFilings.insert(db, row),
    await audit(c, { action: "compliance.filed", entity: "compliance_item", entityId: id, after: row }),
  ]);
  return c.json(found(complianceFilings.firstRow(inserted), "Filing not saved"), 201);
});

complianceRoutes.delete("/api/os/compliance/items/:id/filings/:filingId", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const filingId = Number(c.req.param("filingId"));
  if (!Number.isInteger(filingId) || filingId <= 0) throw new HttpError(400, "Invalid filing id");
  const filing = await complianceFilings.byId(db, filingId);
  if (!filing || filing.itemId !== id) throw new HttpError(404, "Filing not found");
  await db.batch([
    complianceFilings.remove(db, filingId),
    await audit(c, { action: "record.delete", entity: "compliance_filing", entityId: filingId, before: filing }),
  ]);
  return c.body(null, 204);
});
