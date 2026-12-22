import { Hono } from "hono";
import type { AppEnv } from "../env";
import { accountRoutes } from "./accounts";
import { contactRoutes } from "./contacts";
import { mergeRoutes } from "./merge";

/**
 * M1 Sales CRM routes not already in osRoutes/leadRoutes: accounts, contacts and lead merge.
 * Mounted in server/app.ts behind requireUser and GUARDS (accounts/contacts: clients; leads/*: leads).
 */
export const crmRoutes = new Hono<AppEnv>().route("/", accountRoutes).route("/", contactRoutes).route("/", mergeRoutes);
