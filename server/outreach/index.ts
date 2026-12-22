import { Hono } from "hono";
import type { AppEnv } from "../env";
import { importRoutes } from "./import";
import { sequenceRoutes } from "./sequences";
import { targetRoutes } from "./targets";
import { templateRoutes } from "./templates";

/**
 * M2 Outreach: targets, CSV import, message templates and sequences. Mounted in server/app.ts behind
 * requireUser and GUARDS (targets → leads, import → settings, templates and sequences → tasks).
 * The task changes (repeat, sequence steps, the daily reconcile) live in server/crm/tasks.ts.
 */
export const outreachRoutes = new Hono<AppEnv>()
  .route("/", targetRoutes)
  .route("/", importRoutes)
  .route("/", templateRoutes)
  .route("/", sequenceRoutes);
