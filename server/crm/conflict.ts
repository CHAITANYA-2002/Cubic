import type { Context } from "hono";
import type { CrmConflict, StageError } from "../../shared/accounts";
import type { AppEnv } from "../env";

/**
 * A refusal the UI branches on: the JSON body carries a `code` (use_win, capacity, duplicate…) as
 * well as the message. HttpError only carries a message, so CRM handlers run inside withConflicts.
 */
export class CrmConflictError extends Error {
  constructor(
    readonly status: 400 | 409,
    readonly body: CrmConflict,
  ) {
    super(body.message);
  }
}

export const stageConflict = (error: StageError) => new CrmConflictError(error.status, { code: error.code, message: error.message });

type Handler = (c: Context<AppEnv>) => Promise<Response>;

/** Turns a thrown CrmConflictError into its JSON response; everything else goes to app.onError. */
export function withConflicts(handler: Handler): Handler {
  return async (c) => {
    try {
      return await handler(c);
    } catch (error) {
      if (error instanceof CrmConflictError) return c.json(error.body, error.status);
      throw error;
    }
  };
}

/** A JSON body that may be absent (old clients post /win with no body). */
export async function readOptionalJson(c: Context): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await c.req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
