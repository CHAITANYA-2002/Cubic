import { z } from "zod";

// Money convention: every amount is stored in whole major units of its record's own currency.
// INR equivalents come from a snapshot rate (deals, invoices) or the current `fx` document.

export const BILLING_CURRENCIES = ["INR", "USD", "GBP", "EUR"] as const;
export type BillingCurrency = (typeof BILLING_CURRENCIES)[number];

const rate = z.coerce.number().min(0).max(1000);

/** INR per one unit. 0 = not set: saving a record in that currency is refused. */
export const fxInput = z.object({
  USD: rate.default(0),
  GBP: rate.default(0),
  EUR: rate.default(0),
  updatedAt: z.string().default(""),
});
export type Fx = z.infer<typeof fxInput>;

export function rateFor(fx: Fx, currency: BillingCurrency): number {
  if (currency === "INR") return 1;
  const value = fx[currency];
  if (!value) throw new Error(`Set the ${currency} → INR rate in Settings → Billing first`);
  return value;
}

export const toInr = (amount: number, rateToInr: number) => Math.round(amount * rateToInr * 100) / 100;

export function formatMoney(amount: number, currency: BillingCurrency): string {
  const locale = currency === "INR" ? "en-IN" : currency === "GBP" ? "en-GB" : "en-US";
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
}
