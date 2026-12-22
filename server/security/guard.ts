import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { can, type Area } from "../../shared/team";
import type { AppEnv } from "../env";
import { users } from "../db/tables";
import { HttpError } from "../http";
import { SESSION_COOKIE, verifySession } from "./session";

/** Every /api/admin/* (except login/logout) and /api/os/* route sits behind this. */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const claims = await verifySession(c.env.SESSION_SECRET, getCookie(c, SESSION_COOKIE));
  if (!claims) return c.json({ message: "Unauthorized" }, 401);
  const user = await users.byId(c.env.DB, claims.userId);
  if (!user || !user.active || user.tokenVersion !== claims.version) return c.json({ message: "Unauthorized" }, 401);
  c.set("user", user);
  c.header("Cache-Control", "no-store");
  await next();
};

/** Route-level guard on top of requireUser. */
export const requireArea =
  (area: Area): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    if (!can(c.get("user").role, area)) throw new HttpError(403, "Your role cannot open this section.");
    await next();
  };
