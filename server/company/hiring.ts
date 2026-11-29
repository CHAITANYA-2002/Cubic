import { Hono } from "hono";
import { candidateInput, DEFAULT_ONBOARDING, openingInput, type Candidate, type Opening, type Person } from "../../shared/company";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { candidates, openings, people } from "./tables";

/** Job openings and the candidate pipeline. Mounted behind requireUser + the "hiring" area. */
export const hiringRoutes = new Hono<AppEnv>();

const now = () => new Date().toISOString();

// ---- Openings ----

hiringRoutes.get("/api/os/openings", async (c) => c.json(await openings.all(c.env.DB)));

hiringRoutes.post("/api/os/openings", async (c) => {
  const db = c.env.DB;
  const input = openingInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<Opening, "id"> = { ...input, createdAt: stamp, updatedAt: stamp };
  const [inserted] = await db.batch([openings.insert(db, row), ...logActivity(db, "hiring", `Opening added: ${input.title}`)]);
  return c.json(openings.firstRow(inserted), 201);
});

hiringRoutes.patch("/api/os/openings/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = await openings.byId(db, id);
  if (!previous) throw new HttpError(404, "Opening not found");
  const input = openingInput.parse({ ...previous, ...(await readJson(c)) });
  return c.json(openings.firstRow(await openings.update(db, id, { ...input, updatedAt: now() }).run()));
});

hiringRoutes.delete("/api/os/openings/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const linked = await db.prepare("SELECT COUNT(*) AS n FROM candidates WHERE opening_id = ?").bind(id).first<{ n: number }>();
  if (Number(linked?.n ?? 0) > 0) throw new HttpError(409, "Move or remove this opening's candidates first, or mark it Closed.");
  const result = await openings.remove(db, id).run();
  if (result.meta.changes === 0) throw new HttpError(404, "Opening not found");
  return c.body(null, 204);
});

// ---- Candidates ----

hiringRoutes.get("/api/os/candidates", async (c) => c.json(await candidates.all(c.env.DB)));

hiringRoutes.post("/api/os/candidates", async (c) => {
  const db = c.env.DB;
  const input = candidateInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<Candidate, "id"> = { ...input, createdAt: stamp, updatedAt: stamp };
  const [inserted] = await db.batch([candidates.insert(db, row), ...logActivity(db, "hiring", `Candidate added: ${input.name}`)]);
  return c.json(candidates.firstRow(inserted), 201);
});

hiringRoutes.patch("/api/os/candidates/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = await candidates.byId(db, id);
  if (!previous) throw new HttpError(404, "Candidate not found");
  const input = candidateInput.parse({ ...previous, ...(await readJson(c)) });
  const statements = [candidates.update(db, id, { ...input, updatedAt: now() })];
  if (input.stage !== previous.stage) statements.push(...logActivity(db, "hiring", `${input.name}: ${previous.stage} → ${input.stage}`));
  const [updated] = await db.batch(statements);
  return c.json(candidates.firstRow(updated));
});

hiringRoutes.delete("/api/os/candidates/:id", async (c) => {
  const result = await candidates.remove(c.env.DB, parseId(c)).run();
  if (result.meta.changes === 0) throw new HttpError(404, "Candidate not found");
  return c.body(null, 204);
});

/** Marks a candidate Hired and creates their People record with the onboarding checklist. */
hiringRoutes.post("/api/os/candidates/:id/hire", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const candidate = await candidates.byId(db, id);
  if (!candidate) throw new HttpError(404, "Candidate not found");
  const existing = await db.prepare("SELECT id FROM people WHERE candidate_id = ?").bind(id).first<{ id: number }>();
  if (existing) throw new HttpError(409, "This candidate is already in People.");
  const opening = candidate.openingId ? await openings.byId(db, candidate.openingId) : null;
  const body = await readJson(c).catch(() => ({}) as Record<string, unknown>);
  const stamp = now();
  const person: Omit<Person, "id"> = {
    name: candidate.name,
    title: opening?.title ?? "",
    department: opening?.team ?? "",
    type: opening?.type ?? "Full-time",
    status: "Onboarding",
    email: candidate.email,
    phone: candidate.phone,
    location: opening?.location ?? "",
    startDate: typeof body.startDate === "string" ? body.startDate : "",
    endDate: "",
    monthlyPayInr: Number(body.monthlyPayInr ?? 0) || candidate.expectedSalaryInr,
    managerId: opening?.hiringManager ?? null,
    userId: null,
    candidateId: candidate.id,
    onboarding: DEFAULT_ONBOARDING,
    offboarding: [],
    exitType: "",
    exitReason: "",
    notes: "",
    createdAt: stamp,
    updatedAt: stamp,
  };
  const [, inserted] = await db.batch([
    candidates.update(db, id, { stage: "Hired", updatedAt: stamp }),
    people.insert(db, person),
    ...logActivity(db, "people", `Hired ${candidate.name}${opening ? ` as ${opening.title}` : ""}`),
  ]);
  return c.json(people.firstRow(inserted), 201);
});
