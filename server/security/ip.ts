import type { Context } from "hono";
import type { AppEnv } from "../env";
import { clientIp } from "../http";

/** First 16 bytes of SHA-256(value | secret) as hex. Stable per secret, not reversible. */
async function keyedHash(value: string, secret: string): Promise<string> {
  const data = new TextEncoder().encode(`${value}|${secret}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const secretOf = (c: Context<AppEnv>) => c.env.SESSION_SECRET ?? "cubic";

/** The caller's IP, hashed with SESSION_SECRET. Used for rate limits, chats and the audit log. */
export const ipHash = (c: Context<AppEnv>): Promise<string> => keyedHash(clientIp(c), secretOf(c));

/** The caller's user agent, hashed the same way. "" when the request sends none. */
export async function uaHash(c: Context<AppEnv>): Promise<string> {
  const ua = c.req.header("user-agent") ?? "";
  return ua ? keyedHash(`ua:${ua}`, secretOf(c)) : "";
}
