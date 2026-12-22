import { Hono } from "hono";
import type { AppEnv } from "../env";
import { approvalRoutes } from "./approvals";
import { changeRoutes } from "./changes";
import { checklistRoutes } from "./checklists";
import { flagRoutes } from "./flags";
import { moneyRoutes } from "./money";
import { projectTaskRoutes } from "./tasks";
import { timeRoutes } from "./time";

/**
 * M4 Delivery: checklists, change requests, milestone approvals, project tasks, time, money strip
 * and list flags. Mounted in server/app.ts behind requireUser and the "projects" GUARDS
 * (/api/os/projects/*, /api/os/change-requests/*, /api/os/time/*).
 */
export const deliveryRoutes = new Hono<AppEnv>()
  .route("/", flagRoutes)
  .route("/", moneyRoutes)
  .route("/", checklistRoutes)
  .route("/", changeRoutes)
  .route("/", approvalRoutes)
  .route("/", projectTaskRoutes)
  .route("/", timeRoutes);
