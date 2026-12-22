import { fxInput, rateFor, type BillingCurrency, type Fx } from "../shared/money";
import type { D1Database } from "./db/d1";
import { loadDoc, saveDoc } from "./docs";
import { HttpError } from "./http";

/** Exchange rates (INR per unit) in the `fx` app doc. Unset rates are 0. */
export const loadFx = (db: D1Database): Promise<Fx> => loadDoc(db, "fx", fxInput);

export const saveFx = (db: D1Database, fx: Fx): Promise<void> => saveDoc(db, "fx", fx);

/** rateFor, with a missing rate turned into a 400 for the API caller. */
export function serverRateFor(fx: Fx, currency: BillingCurrency): number {
  try {
    return rateFor(fx, currency);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Set the exchange rate first");
  }
}
