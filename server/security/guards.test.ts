import { describe, expect, it } from "vitest";
import app from "../app";
import { requireUser } from "./guard";

// Every /api/os/ route must sit behind a section guard (requireArea from GUARDS in server/app.ts)
// unless its handler checks the role itself. This test fails when a module adds a route under a
// prefix nobody guards.

/** Routes whose handlers check the role themselves, because what they return depends on it. */
const HANDLER_CHECKED = [
  "/api/os/state", // redactState
  "/api/os/team", // team list: names for everyone, full rows for the owner
  "/api/os/team/security",
  "/api/os/team/:id",
  "/api/os/team/:id/unlock",
  "/api/os/team/:id/reset-2fa",
  "/api/os/me",
  "/api/os/assignment",
  "/api/os/timeline/:entity/:id",
  "/api/os/export",
  "/api/os/settings",
  "/api/os/search", // per-source area checks
  "/api/os/activity", // per-item area checks
];

type Route = { path: string; method: string; handler: unknown };

const segments = (path: string) => path.split("/").filter(Boolean);

/** Hono-style match: ":param" matches one segment, a trailing "*" matches the rest (or nothing). */
export function guardMatches(guard: string, route: string): boolean {
  const g = segments(guard);
  const r = segments(route);
  const wildcard = g[g.length - 1] === "*";
  const fixed = wildcard ? g.slice(0, -1) : g;
  if (wildcard ? r.length < fixed.length : r.length !== fixed.length) return false;
  return fixed.every((part, i) => part === r[i] || part.startsWith(":") || r[i].startsWith(":"));
}

const routes = (app as unknown as { routes: Route[] }).routes;
const guards = routes.filter((r) => r.method === "ALL" && r.path.startsWith("/api/os/") && r.path !== "/api/os/*" && r.handler !== requireUser).map((r) => r.path);
const handlers = routes.filter((r) => r.method !== "ALL" && r.path.startsWith("/api/os/"));

describe("route guards", () => {
  it("matches guard patterns like Hono", () => {
    expect(guardMatches("/api/os/leads/*", "/api/os/leads/:id")).toBe(true);
    expect(guardMatches("/api/os/leads/*", "/api/os/leads")).toBe(true);
    expect(guardMatches("/api/os/leads", "/api/os/leads/:id")).toBe(false);
    expect(guardMatches("/api/os/leads/:id/convert", "/api/os/leads/:id/convert")).toBe(true);
  });

  it("finds the GUARDS list on the app", () => {
    expect(guards).toContain("/api/os/reports/*");
    expect(guards).toContain("/api/os/audit");
    expect(handlers.length).toBeGreaterThan(20);
  });

  it("guards every /api/os route or lists it as handler-checked", () => {
    const unguarded = Array.from(new Set(handlers.map((r) => r.path))).filter((path) => !HANDLER_CHECKED.includes(path) && !guards.some((guard) => guardMatches(guard, path)));
    expect(unguarded).toEqual([]);
  });

  it("lists only handler-checked routes that exist", () => {
    const paths = new Set(handlers.map((r) => r.path));
    expect(HANDLER_CHECKED.filter((path) => !paths.has(path))).toEqual([]);
  });
});
