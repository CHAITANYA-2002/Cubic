import { Hono } from "hono";
import type { AppEnv } from "../env";
import { complianceRoutes } from "./compliance";
import { planRoutes } from "./plans";
import { renewalRoutes } from "./renewals";
import { ticketRoutes } from "./tickets";

/**
 * M5 Care, renewals and compliance. Mounted in server/app.ts behind requireUser and GUARDS:
 * care-plans, tickets and renewals need "care"; compliance/* (incl. subscriptions) needs "compliance".
 */
export const careRoutes = new Hono<AppEnv>()
  .route("/", planRoutes)
  .route("/", ticketRoutes)
  .route("/", renewalRoutes)
  .route("/", complianceRoutes);
