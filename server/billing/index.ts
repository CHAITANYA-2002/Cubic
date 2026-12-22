import { Hono } from "hono";
import type { AppEnv } from "../env";
import { creditNoteRoutes } from "./credit-notes";
import { gstReturnRoutes } from "./gst-return";
import { milestoneRoutes } from "./milestone";
import { paymentRoutes } from "./payments";
import { quoteRoutes } from "./quotes";
import { billingSettingsRoutes } from "./settings";
import { statementRoutes } from "./statement";

/**
 * M3 Billing and GST. Mounted in server/app.ts behind requireUser and GUARDS: every path sits under
 * /api/os/invoices/*, /api/os/payments*, /api/os/credit-notes*, /api/os/billing/* or /api/os/fx (all "invoices").
 * Settings and FX writes also need the "settings" area, checked in the handler.
 */
export const billingRoutes = new Hono<AppEnv>()
  .route("/", milestoneRoutes)
  .route("/", paymentRoutes)
  .route("/", creditNoteRoutes)
  .route("/", quoteRoutes)
  .route("/", billingSettingsRoutes)
  .route("/", statementRoutes)
  .route("/", gstReturnRoutes);
