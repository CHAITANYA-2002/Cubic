import { formatMoney, type BillingCurrency } from "@shared/money";
import { useMe } from "@/lib/workspace-api";

/** Money is shown only to roles with the invoices area; the server enforces the same rule. */
export function useHasMoney(): boolean {
  return useMe().areas.includes("invoices");
}

export const money = (amount: number, currency: BillingCurrency) => formatMoney(amount, currency);

export const chipButton = "rounded-full border border-white/10 px-3 py-1 text-xs t-secondary hover:border-white/30";
