import { Hono } from "hono";
import type { AppEnv } from "../env";
import { backupRoutes } from "./backup";
import { clientRoutes } from "./clients";
import { coreRoutes } from "./core";
import { dealRoutes } from "./deals";
import { deleteRoutes } from "./deletes";
import { documentRoutes } from "./documents";
import { extrasRoutes } from "./extras";
import { invoiceRoutes } from "./invoices";
import { projectRoutes } from "./projects";

/** Every /api/os/* route. Mounted behind requireUser. */
export const osRoutes = new Hono<AppEnv>()
  .route("/", coreRoutes)
  .route("/", backupRoutes)
  .route("/", dealRoutes)
  .route("/", clientRoutes)
  .route("/", projectRoutes)
  .route("/", invoiceRoutes)
  .route("/", extrasRoutes)
  .route("/", documentRoutes)
  .route("/", deleteRoutes);

export { portalRoutes } from "./portal";
