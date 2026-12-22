import { Hono } from "hono";
import type { AppEnv } from "../env";
import { auditRoutes } from "../security/audit-routes";
import { healthRoutes } from "./health";
import { moneyReportRoutes } from "./money";
import { salesReportRoutes } from "./sales";
import { weeklyRoutes } from "./weekly";

/**
 * M6: reports, goals, weekly reviews, the audit log and the health card. Mounted in server/app.ts
 * behind requireUser; GUARDS give /reports, /goals and /reviews the "reports" area, /audit the
 * "audit" area (owner only) and /health the "settings" area.
 */
export const reportRoutes = new Hono<AppEnv>()
  .route("/", salesReportRoutes)
  .route("/", moneyReportRoutes)
  .route("/", weeklyRoutes)
  .route("/", auditRoutes)
  .route("/", healthRoutes);
