import { addDays, addMonths, daysBetween, monthEnd, weekStart } from "./reports-dates";
import { payrollForMonth, type PayrollPerson } from "./reports-money";

// The 13-week cash forecast and runway. Inputs are already in rupees; the server converts each
// record with its own currency before calling in.

export type CashEvent = { date: string; amount: number; label: string };
export type ForecastInput = {
  today: string;
  weeks: number;
  balance: number;
  /** Open invoices: remaining balance, its GST share, and when it is due. */
  openInvoices: Array<{ clientId: number; dueDate: string; issueDate: string; balanceInr: number; gstInr: number; label: string }>;
  /** Average days late per client (see avgDaysLate). */
  lateDays: Map<number, number>;
  milestones: CashEvent[];
  carePlans: Array<{ startDate: string; monthlyInr: number; label: string }>;
  recurring: Array<{ dayOfMonth: number; amountInr: number; label: string }>;
  people: PayrollPerson[];
  subscriptions: Array<{ nextRenewal: string; amountInr: number; cycle: string; label: string }>;
  otherExpensesMonthlyInr: number;
  gstRegistered: boolean;
  pipeline: CashEvent[];
};
export type ForecastLine = { label: string; amount: number };
export type ForecastWeek = { weekStart: string; inflow: number; outflow: number; net: number; closing: number; lines: ForecastLine[] };
export type CashForecast = { weeks: ForecastWeek[]; lowest: { weekStart: string; closing: number } | null; monthlyBurn: number; runwayMonths: number | null };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Average days each client paid after the due date (early payers count as 0). */
export function avgDaysLate(paid: Array<{ clientId: number; dueDate: string; lastPaymentDate: string }>): Map<number, number> {
  const groups = new Map<number, number[]>();
  paid.filter((p) => p.dueDate && p.lastPaymentDate).forEach((p) => {
    groups.set(p.clientId, [...(groups.get(p.clientId) ?? []), Math.max(0, daysBetween(p.dueDate, p.lastPaymentDate))]);
  });
  return new Map(Array.from(groups.entries()).map(([id, days]) => [id, Math.round(days.reduce((a, b) => a + b, 0) / days.length)]));
}

/** Monthly average of expenses over the last three full months. */
export function trailingMonthlyAverage(expenses: Array<{ date: string; amount: number }>, today: string): number {
  const end = addDays(`${today.slice(0, 7)}-01`, -1);
  const start = addMonths(`${today.slice(0, 7)}-01`, -3);
  const total = expenses.filter((e) => e.date >= start && e.date <= end).reduce((sum, e) => sum + e.amount, 0);
  return round2(total / 3);
}

/** Every date a monthly event falls on inside [from, to], on its day of month (clamped). */
export function monthlyDates(day: number, from: string, to: string): string[] {
  const dates: string[] = [];
  for (let month = `${from.slice(0, 7)}-01`; month <= to; month = addMonths(month, 1)) {
    const last = Number(monthEnd(month).slice(8, 10));
    const date = `${month.slice(0, 8)}${String(Math.min(day, last)).padStart(2, "0")}`;
    if (date >= from && date <= to) dates.push(date);
  }
  return dates;
}

const CYCLE_MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, annual: 12 };

/** Renewal dates inside the window, rolling forward by the cycle; one-off renews once. An overdue renewal lands on `from`. */
export function renewalDates(next: string, cycle: string, from: string, to: string): string[] {
  if (!next) return [];
  const step = CYCLE_MONTHS[cycle];
  const dates: string[] = next < from ? [from] : [];
  for (let date = next; step || date === next; date = addMonths(date, step)) {
    if (date > to) break;
    if (date >= from) dates.push(date);
    if (!step) break;
  }
  return dates;
}

function inflows(input: ForecastInput, to: string): CashEvent[] {
  const invoices = input.openInvoices.map((inv) => ({
    date: addDays(inv.dueDate || inv.issueDate, input.lateDays.get(inv.clientId) ?? 0),
    amount: inv.balanceInr,
    label: inv.label,
  }));
  const care = input.carePlans.flatMap((plan) => monthlyDates(Number(plan.startDate.slice(8, 10)) || 1, input.today, to).map((date) => ({ date, amount: plan.monthlyInr, label: plan.label })));
  const recurring = input.recurring.flatMap((rule) => monthlyDates(rule.dayOfMonth, input.today, to).map((date) => ({ date, amount: rule.amountInr, label: rule.label })));
  return [...invoices, ...input.milestones, ...care, ...recurring, ...input.pipeline];
}

function gstOutflows(input: ForecastInput): CashEvent[] {
  if (!input.gstRegistered) return [];
  // GST on what comes in during a month is paid with GSTR-3B on the 20th of the next month.
  return input.openInvoices
    .filter((inv) => inv.gstInr > 0)
    .map((inv) => {
      const received = addDays(inv.dueDate || inv.issueDate, input.lateDays.get(inv.clientId) ?? 0);
      return { date: `${addMonths(`${received.slice(0, 7)}-01`, 1).slice(0, 8)}20`, amount: inv.gstInr, label: "GST payable" };
    });
}

function outflows(input: ForecastInput, start: string, to: string): CashEvent[] {
  const payroll = monthlyDates(31, input.today, to).map((date) => ({ date, amount: payrollForMonth(input.people, date.slice(0, 7)), label: "Payroll" }));
  const subs = input.subscriptions.flatMap((s) => renewalDates(s.nextRenewal, s.cycle, input.today, to).map((date) => ({ date, amount: s.amountInr, label: s.label })));
  const weekly = round2((input.otherExpensesMonthlyInr * 12) / 52);
  const other = Array.from({ length: input.weeks }, (_, i) => ({ date: addDays(start, i * 7), amount: weekly, label: "Other expenses (3-month average)" }));
  return [...payroll.filter((p) => p.amount > 0), ...subs, ...other.filter((o) => o.amount > 0), ...gstOutflows(input)];
}

/** Week index from the forecast start; anything already late lands in week 0. */
const weekIndex = (start: string, date: string) => Math.max(0, Math.floor(daysBetween(start, date) / 7));

function bucket(events: CashEvent[], start: string, weeks: number): ForecastLine[][] {
  const lines: ForecastLine[][] = Array.from({ length: weeks }, () => []);
  events.forEach((e) => {
    const i = weekIndex(start, e.date);
    if (i < weeks && e.amount !== 0) lines[i] = [...lines[i], { label: e.label, amount: round2(e.amount) }];
  });
  return lines;
}

/** Monthly burn for runway: payroll this month, other expenses and subscriptions as a monthly figure. */
function monthlyBurn(input: ForecastInput): number {
  const subs = input.subscriptions.reduce((sum, s) => sum + s.amountInr / (CYCLE_MONTHS[s.cycle] ?? 12), 0);
  return round2(payrollForMonth(input.people, input.today.slice(0, 7)) + input.otherExpensesMonthlyInr + subs);
}

/** Week-by-week inflows, outflows and closing balance, the lowest week, and runway in months. */
export function forecastCash(input: ForecastInput): CashForecast {
  const start = weekStart(input.today);
  const to = addDays(start, input.weeks * 7 - 1);
  const ins = bucket(inflows(input, to), start, input.weeks);
  const outs = bucket(outflows(input, start, to), start, input.weeks);
  let closing = input.balance;
  const weeks = ins.map((inLines, i) => {
    const inflow = round2(inLines.reduce((s, l) => s + l.amount, 0));
    const outflow = round2(outs[i].reduce((s, l) => s + l.amount, 0));
    closing = round2(closing + inflow - outflow);
    return { weekStart: addDays(start, i * 7), inflow, outflow, net: round2(inflow - outflow), closing, lines: [...inLines, ...outs[i].map((l) => ({ ...l, amount: -l.amount }))] };
  });
  const lowest = weeks.reduce<ForecastWeek | null>((low, w) => (!low || w.closing < low.closing ? w : low), null);
  const burn = monthlyBurn(input);
  return {
    weeks,
    lowest: lowest ? { weekStart: lowest.weekStart, closing: lowest.closing } : null,
    monthlyBurn: burn,
    runwayMonths: burn > 0 ? Math.round((input.balance / burn) * 10) / 10 : null,
  };
}
