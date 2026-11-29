import { Hono } from "hono";
import { z } from "zod";
import { DEFAULT_OFFBOARDING, EXIT_TYPES, personInput, type Person } from "../../shared/company";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { people } from "./tables";

/** Employees, interns and contractors. Mounted behind requireUser + the "people" area. */
export const peopleRoutes = new Hono<AppEnv>();

const now = () => new Date().toISOString();

peopleRoutes.get("/api/os/people", async (c) => c.json(await people.all(c.env.DB)));

peopleRoutes.post("/api/os/people", async (c) => {
  const db = c.env.DB;
  const input = personInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<Person, "id"> = { ...input, createdAt: stamp, updatedAt: stamp };
  const [inserted] = await db.batch([people.insert(db, row), ...logActivity(db, "people", `Added ${input.name}${input.title ? ` (${input.title})` : ""}`)]);
  return c.json(people.firstRow(inserted), 201);
});

peopleRoutes.patch("/api/os/people/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = await people.byId(db, id);
  if (!previous) throw new HttpError(404, "Person not found");
  const input = personInput.parse({ ...previous, ...(await readJson(c)) });
  const statements = [people.update(db, id, { ...input, updatedAt: now() })];
  if (input.status !== previous.status) statements.push(...logActivity(db, "people", `${input.name}: ${previous.status} → ${input.status}`));
  const [updated] = await db.batch(statements);
  return c.json(people.firstRow(updated));
});

peopleRoutes.delete("/api/os/people/:id", async (c) => {
  const result = await people.remove(c.env.DB, parseId(c)).run();
  if (result.meta.changes === 0) throw new HttpError(404, "Person not found");
  return c.body(null, 204);
});

const offboardInput = z.object({
  exitType: z.enum(EXIT_TYPES).refine((value) => value !== "", "Choose why they are leaving"),
  exitReason: z.string().trim().max(1000).default(""),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the last working day"),
  revokeLogin: z.boolean().default(false),
});

/**
 * Starts an exit: sets the last day and reason, moves the person to "On notice" (or "Exited" if the
 * last day has passed) and loads the offboarding checklist. When asked, and when the caller is the
 * owner, their Cubic OS login is switched off and every session they hold is signed out.
 */
peopleRoutes.post("/api/os/people/:id/offboard", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const person = await people.byId(db, id);
  if (!person) throw new HttpError(404, "Person not found");
  const input = offboardInput.parse(await readJson(c));
  const today = now().slice(0, 10);
  const status = input.endDate <= today ? "Exited" : "On notice";
  const offboarding = person.offboarding.length > 0 ? person.offboarding : DEFAULT_OFFBOARDING;

  const user = c.get("user");
  const revoke = input.revokeLogin && person.userId !== null && user.role === "owner";
  const checklist = revoke ? offboarding.map((item) => (item.label.startsWith("Cubic OS login") ? { ...item, done: true } : item)) : offboarding;

  const statements = [
    people.update(db, id, { status, endDate: input.endDate, exitType: input.exitType, exitReason: input.exitReason, offboarding: checklist, updatedAt: now() }),
    ...logActivity(db, "people", `${person.name}: exit started (${input.exitType}), last day ${input.endDate}`),
  ];
  if (revoke) {
    statements.push(
      db.prepare("UPDATE users SET active = 0, token_version = token_version + 1, updated_at = ? WHERE id = ? AND role <> 'owner'").bind(now(), person.userId),
    );
  }
  const [updated] = await db.batch(statements);
  return c.json({ person: people.firstRow(updated), loginRevoked: revoke });
});
