import { describe, expect, it } from "vitest";
import type { Invoice, LineItem } from "./os";
import {
  addMonths,
  ageBucket,
  ageing,
  avgDaysLate,
  avgDeal90,
  buildPnl,
  revenueByClient,
  closeRate90,
  collectedExGst,
  cycleTimeDays,
  daysInStage,
  dashboardScorecard,
  forecastCash,
  funnel,
  fyBounds,
  fyOf,
  goalFor,
  invoiceOpenBalance,
  lossReasons,
  monthlyDates,
  monthMoney,
  payrollForMonth,
  periodBounds,
  quarterOf,
  qualifiedConversations,
  referralShare,
  renewalDates,
  scorecard,
  scoreRow,
  trailingMonthlyAverage,
  utilisation,
  weekStart,
  type CreditNoteRow,
  type ForecastInput,
  type MoneyInvoice,
  type PaymentRow,
  type ReportDeal,
} from "./reports";

const item = (rateInr: number, qty = 1): LineItem => ({ description: "Work", qty, rateInr, sac: "" });

const inv = (over: Partial<MoneyInvoice> = {}): MoneyInvoice => ({
  id: 1,
  clientId: 1,
  kind: "invoice",
  status: "Sent",
  issueDate: "2026-05-10",
  dueDate: "2026-05-25",
  items: [item(100_000)],
  gstMode: "igst",
  gstRate: 18,
  currency: "INR",
  fxToInr: 1,
  ...over,
});

const pay = (over: Partial<PaymentRow> = {}): PaymentRow => ({ id: 1, invoiceId: 1, clientId: 1, date: "2026-05-20", amount: 0, tds: 0, inrReceived: 0, bankChargesInr: 0, ...over });

const note = (over: Partial<CreditNoteRow> = {}): CreditNoteRow => ({
  id: 1,
  invoiceId: 1,
  clientId: 1,
  issueDate: "2026-06-05",
  items: [item(10_000)],
  gstMode: "igst",
  gstRate: 18,
  currency: "INR",
  fxToInr: 1,
  ...over,
});

const deal = (over: Partial<ReportDeal> = {}): ReportDeal => ({
  id: 1,
  title: "Deal",
  stage: "Lead",
  source: "Website form",
  service: "Web",
  valueInr: 100_000,
  probability: 5,
  createdAt: "2026-10-01T10:00:00.000Z",
  wonAt: "",
  lostAt: "",
  stageChangedAt: "",
  lostReasonCode: "",
  lostReason: "",
  leadId: null,
  referredByClientId: null,
  assignedTo: null,
  nextActionDate: "",
  ...over,
});

describe("report dates", () => {
  it("knows Indian financial years and quarters", () => {
    expect(fyOf("2026-04-01")).toBe("26-27");
    expect(fyOf("2027-03-31")).toBe("26-27");
    expect(quarterOf("2026-12-22")).toBe("FY26-27-Q3");
    expect(quarterOf("2027-01-02")).toBe("FY26-27-Q4");
    expect(fyBounds("26-27").months[0]).toBe("2026-04");
    expect(fyBounds("26-27").months[11]).toBe("2027-03");
    expect(periodBounds("FY26-27-Q1")).toEqual({ from: "2026-04-01", to: "2026-06-30" });
    expect(periodBounds("2027-02")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(periodBounds("FY26-27")).toEqual({ from: "2026-04-01", to: "2027-03-31" });
    expect(periodBounds("bad")).toBeNull();
  });
  it("clamps month arithmetic and finds Mondays", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
  });
});

describe("P&L", () => {
  const people = [
    { monthlyPayInr: 50_000, startDate: "2026-06-15", endDate: "" },
    { monthlyPayInr: 30_000, startDate: "2025-01-01", endDate: "2026-07-10" },
  ];

  it("counts payroll for each month a person is active", () => {
    expect(payrollForMonth(people, "2026-05")).toBe(30_000);
    expect(payrollForMonth(people, "2026-06")).toBe(80_000);
    expect(payrollForMonth(people, "2026-07")).toBe(80_000);
    expect(payrollForMonth(people, "2026-08")).toBe(50_000);
  });

  it("strips GST from billed and collected amounts", () => {
    const pnl = buildPnl({
      fy: "26-27",
      invoices: [inv()],
      payments: [pay({ amount: 108_000, tds: 10_000 })],
      creditNotes: [],
      expenses: [],
      people: [],
      registered: true,
    });
    const may = pnl.months.find((m) => m.month === "2026-05")!;
    expect(may.billedTaxable).toBe(100_000);
    expect(may.billedGst).toBe(18_000);
    expect(may.collectedExGst).toBe(100_000);
    expect(may.gstCollected).toBe(18_000);
    expect(may.tdsWithheld).toBe(10_000);
    expect(may.net).toBe(100_000);
    expect(may.marginPct).toBe(100);
  });

  it("uses the FX snapshot for billing and INR received for foreign collections", () => {
    const usd = inv({ currency: "USD", fxToInr: 85, gstMode: "export_lut", items: [item(1_000)] });
    const pnl = buildPnl({ fy: "26-27", invoices: [usd], payments: [pay({ amount: 1_000, inrReceived: 84_100 })], creditNotes: [], expenses: [], people: [], registered: true });
    const may = pnl.months.find((m) => m.month === "2026-05")!;
    expect(may.billedTaxable).toBe(85_000);
    expect(may.billedGst).toBe(0);
    expect(may.collectedExGst).toBe(84_100);
  });

  it("subtracts credit notes in the month they are issued", () => {
    const pnl = buildPnl({ fy: "26-27", invoices: [inv()], payments: [], creditNotes: [note()], expenses: [], people: [], registered: true });
    const june = pnl.months.find((m) => m.month === "2026-06")!;
    expect(june.billedTaxable).toBe(-10_000);
    expect(june.billedGst).toBe(-1_800);
    expect(pnl.total.billedTaxable).toBe(90_000);
  });

  it("nets an invoice cancelled by a full credit note in the same month to zero", () => {
    const cancelled = inv({ status: "Cancelled" });
    const full = note({ issueDate: "2026-05-20", items: [item(100_000)] });
    const pnl = buildPnl({ fy: "26-27", invoices: [cancelled], payments: [], creditNotes: [full], expenses: [], people: [], registered: true });
    const may = pnl.months.find((m) => m.month === "2026-05")!;
    expect(may.billedTaxable).toBe(0);
    expect(may.billedGst).toBe(0);
    expect(revenueByClient([cancelled], [full], new Map(), "2026-04-01", "2027-03-31")[0]?.valueInr).toBe(0);
  });

  it("keeps a credit-cancelled invoice in the month it was issued when credited later", () => {
    const pnl = buildPnl({ fy: "26-27", invoices: [inv({ status: "Cancelled" })], payments: [], creditNotes: [note({ items: [item(100_000)] })], expenses: [], people: [], registered: true });
    expect(pnl.months.find((m) => m.month === "2026-05")!.billedTaxable).toBe(100_000);
    expect(pnl.months.find((m) => m.month === "2026-06")!.billedTaxable).toBe(-100_000);
  });

  it("leaves out an invoice cancelled without a credit note", () => {
    const pnl = buildPnl({ fy: "26-27", invoices: [inv({ status: "Cancelled" })], payments: [], creditNotes: [], expenses: [], people: [], registered: true });
    expect(pnl.total.billedTaxable).toBe(0);
  });

  it("splits direct costs, overheads and payroll, and counts GST as cost when unregistered", () => {
    const expenses = [
      { date: "2026-05-02", category: "Contractors" as const, amountInr: 20_000, gstInr: 0, itcEligible: false, projectId: null },
      { date: "2026-05-03", category: "Software & tools" as const, amountInr: 1_000, gstInr: 180, itcEligible: true, projectId: null },
      { date: "2026-05-04", category: "Hosting & domains" as const, amountInr: 500, gstInr: 90, itcEligible: false, projectId: 7 },
    ];
    const registered = buildPnl({ fy: "26-27", invoices: [], payments: [], creditNotes: [], expenses, people, registered: true }).months[1];
    expect(registered.directCosts).toBe(20_590);
    expect(registered.overheads).toEqual({ "Software & tools": 1_000 });
    expect(registered.payroll).toBe(30_000);
    expect(registered.net).toBe(-51_590);
    expect(registered.marginPct).toBeNull();
    const unregistered = buildPnl({ fy: "26-27", invoices: [], payments: [], creditNotes: [], expenses, people: [], registered: false }).months[1];
    expect(unregistered.overheadsTotal).toBe(1_180);
  });
});

describe("balances and ageing", () => {
  it("nets payments, TDS and credit notes off the balance", () => {
    expect(invoiceOpenBalance(inv(), [pay({ amount: 50_000, tds: 8_000 })], [note()])).toBe(118_000 - 58_000 - 11_800);
    expect(invoiceOpenBalance(inv(), [pay({ amount: 200_000 })], [])).toBe(0);
  });

  it("puts bucket edges at 15/16, 30/31 and 60/61 days", () => {
    expect(ageBucket(-1)).toBe("notDue");
    expect(ageBucket(0)).toBe("d0_15");
    expect(ageBucket(15)).toBe("d0_15");
    expect(ageBucket(16)).toBe("d16_30");
    expect(ageBucket(30)).toBe("d16_30");
    expect(ageBucket(31)).toBe("d31_60");
    expect(ageBucket(60)).toBe("d31_60");
    expect(ageBucket(61)).toBe("d60p");
  });

  it("groups open balances by client in rupees", () => {
    const rows = [
      inv({ id: 1, clientId: 1, dueDate: "2026-12-01" }),
      inv({ id: 2, clientId: 1, dueDate: "2026-10-01" }),
      inv({ id: 3, clientId: 2, dueDate: "2027-01-10", currency: "USD", fxToInr: 80, gstMode: "export_lut", items: [item(100)] }),
      inv({ id: 4, clientId: 2, status: "Paid" }),
    ];
    const result = ageing(rows, [], [], new Map([[1, "Acme"]]), "2026-12-22");
    expect(result.rows[0]).toMatchObject({ clientName: "Acme", d16_30: 118_000, d60p: 118_000, total: 236_000, invoices: 2 });
    expect(result.rows[1]).toMatchObject({ clientName: "Client #2", notDue: 8_000 });
    expect(result.totals.total).toBe(244_000);
  });

  it("works out collected ex-GST for INR payments", () => {
    expect(collectedExGst(pay({ amount: 59_000 }), inv())).toBe(50_000);
  });
});

describe("dashboard money", () => {
  it("reports profit ex-GST after payroll and receivable net of payments", () => {
    const money = monthMoney({
      month: "2026-05",
      today: "2026-05-30",
      invoices: [inv(), inv({ id: 2, dueDate: "2026-06-30" })],
      payments: [pay({ amount: 59_000 })],
      creditNotes: [],
      expenses: [{ date: "2026-05-02", category: "Other", amountInr: 5_000, gstInr: 0, itcEligible: false, projectId: null }],
      people: [{ monthlyPayInr: 20_000, startDate: "", endDate: "" }],
      registered: true,
    });
    expect(money.collectedInr).toBe(59_000);
    expect(money.collectedExGstInr).toBe(50_000);
    expect(money.profitInr).toBe(25_000);
    expect(money.receivableInr).toBe(59_000 + 118_000);
    expect(money.overdueReceivableInr).toBe(59_000);
  });
});

describe("sales metrics", () => {
  const today = "2026-12-22";
  const deals = [
    deal({ id: 1, stage: "Won", wonAt: "2026-12-01T00:00:00.000Z", valueInr: 200_000, createdAt: "2026-11-01T00:00:00.000Z", source: "Referral" }),
    deal({ id: 2, stage: "Won", wonAt: "2026-10-01T00:00:00.000Z", valueInr: 100_000, createdAt: "2026-09-21T00:00:00.000Z" }),
    deal({ id: 3, stage: "Lost", lostAt: "2026-11-15T00:00:00.000Z", lostReasonCode: "Price", lostReason: "Went with a cheaper studio", valueInr: 50_000 }),
    deal({ id: 4, stage: "Won", wonAt: "2026-08-01T00:00:00.000Z", valueInr: 900_000 }),
    deal({ id: 5, stage: "Proposal", stageChangedAt: "2026-12-01T00:00:00.000Z" }),
    deal({ id: 6, stage: "Qualified", stageChangedAt: "2026-12-20T00:00:00.000Z" }),
  ];

  it("computes trailing-90 close rate and average deal", () => {
    expect(closeRate90(deals, today)).toBe(67);
    expect(avgDeal90(deals, today)).toBe(150_000);
    expect(closeRate90([], today)).toBeNull();
    expect(avgDeal90([], today)).toBeNull();
  });

  it("measures cycle time and days in stage", () => {
    expect(cycleTimeDays(deals, "2026-09-24", today)).toBe(20);
    const ages = daysInStage(deals, today);
    expect(ages.map((a) => a.dealId)).toEqual([5, 6]);
    expect(ages[0]).toMatchObject({ days: 21, stale: true });
    expect(ages[1]).toMatchObject({ days: 2, stale: false });
  });

  it("builds the funnel from leads, deals and stage history", () => {
    const history = [
      { dealId: 3, fromStage: "Qualified", toStage: "Proposal", at: "2026-10-05" },
      { dealId: 3, fromStage: "Proposal", toStage: "Lost", at: "2026-11-15" },
    ];
    const rows = funnel(
      [{ source: "Website form", createdAt: "2026-10-02" }],
      [deal({ id: 3, stage: "Lost", leadId: 9 }), deal({ id: 7, stage: "Won", source: "Website form" }), deal({ id: 8, stage: "Discovery", source: "Referral" })],
      history,
      "2026-10-01",
      "2026-10-31",
    );
    expect(rows.find((r) => r.source === "Website form")).toEqual({ source: "Website form", lead: 2, qualified: 2, discovery: 2, proposal: 2, won: 1 });
    expect(rows.find((r) => r.source === "Referral")).toEqual({ source: "Referral", lead: 1, qualified: 1, discovery: 1, proposal: 0, won: 0 });
  });

  it("groups loss reasons with verbatim notes and counts referral share", () => {
    expect(lossReasons(deals, "2026-11-01", today)).toEqual([{ reason: "Price", count: 1, valueInr: 50_000, notes: ["Went with a cheaper studio"] }]);
    expect(referralShare(deals, "2026-09-24", today)).toEqual({ won: 2, referred: 1, pct: 50 });
  });

  it("counts first arrivals at Qualified as conversations", () => {
    const history = [
      { dealId: 5, fromStage: "Lead", toStage: "Qualified", at: "2026-12-16T10:00:00.000Z" },
      { dealId: 5, fromStage: "Qualified", toStage: "Proposal", at: "2026-12-18T10:00:00.000Z" },
      { dealId: 6, fromStage: "Lead", toStage: "Qualified", at: "2026-11-01T10:00:00.000Z" },
    ];
    expect(qualifiedConversations(deals, history, "2026-12-14", "2026-12-20")).toBe(1);
  });
});

describe("scorecard", () => {
  it("computes progress against a goal", () => {
    expect(scoreRow("deals_won", "Won", "count", 3, 4).progress).toBe(0.75);
    expect(scoreRow("deals_won", "Won", "count", 6, 4).progress).toBe(1.5);
    expect(scoreRow("deals_won", "Won", "count", null, 4).progress).toBeNull();
    expect(scoreRow("deals_won", "Won", "count", 3, null).progress).toBeNull();
  });

  it("falls back through periods when looking up goals", () => {
    const goals = [{ period: "FY26-27-Q3", metric: "booked_inr" as const, target: 900_000 }];
    expect(goalFor(goals, "booked_inr", ["2026-12", "FY26-27-Q3"])).toBe(900_000);
    expect(goalFor(goals, "new_leads", ["2026-12", "FY26-27-Q3"])).toBeNull();
  });

  it("scores a month, defaulting utilisation to 30 build hours a week", () => {
    const rows = scorecard(
      {
        deals: [deal({ stage: "Won", wonAt: "2026-12-05T00:00:00.000Z", valueInr: 300_000 })],
        history: [],
        leads: [{ source: "Phone", createdAt: "2026-12-02T00:00:00.000Z" }],
        collectedExGstInr: 120_000,
        minutesLogged: 4 * 30 * 60,
        goals: [{ period: "2026-12", metric: "booked_inr", target: 600_000 }],
      },
      "2026-12",
      "2026-12-01",
      "2026-12-28",
    );
    expect(rows.find((r) => r.metric === "booked_inr")).toMatchObject({ actual: 300_000, target: 600_000, progress: 0.5 });
    expect(rows.find((r) => r.metric === "new_leads")?.actual).toBe(1);
    expect(rows.find((r) => r.metric === "referral_share_pct")?.target).toBe(50);
    expect(rows.find((r) => r.metric === "utilisation_pct")?.actual).toBe(100);
    expect(utilisation(60 * 15, 1, 30)).toBe(50);
  });
});

describe("dashboard scorecard", () => {
  it("shows this week, trailing 90 days, this quarter and four weeks of utilisation", () => {
    const rows = dashboardScorecard(
      {
        deals: [deal({ stage: "Won", wonAt: "2026-11-20T00:00:00.000Z", valueInr: 400_000, createdAt: "2026-12-21T09:00:00.000Z" })],
        history: [],
        leads: [],
        collectedExGstInr: 0,
        minutesLogged: 2 * 30 * 60,
        goals: [
          { period: "2026-12", metric: "qualified_conversations", target: 31 },
          { period: "FY26-27", metric: "booked_inr", target: 4_000_000 },
          { period: "FY26-27-Q3", metric: "close_rate_pct", target: 40 },
        ],
      },
      "2026-12-22",
    );
    expect(rows.map((r) => r.metric)).toEqual(["qualified_conversations", "close_rate_pct", "avg_deal_inr", "booked_inr", "utilisation_pct"]);
    expect(rows[0]).toMatchObject({ actual: 1, target: 7 });
    expect(rows[1]).toMatchObject({ actual: 100, target: 40 });
    expect(rows[3]).toMatchObject({ actual: 400_000, target: 1_000_000, progress: 0.4 });
    expect(rows[4]).toMatchObject({ actual: 50, target: 100 });
  });
});

describe("cash forecast", () => {
  const base: ForecastInput = {
    today: "2026-12-22",
    weeks: 13,
    balance: 100_000,
    openInvoices: [],
    lateDays: new Map(),
    milestones: [],
    carePlans: [],
    recurring: [],
    people: [],
    subscriptions: [],
    otherExpensesMonthlyInr: 0,
    gstRegistered: false,
    pipeline: [],
  };

  it("shifts expected receipts by the client's average days late", () => {
    const lateDays = avgDaysLate([
      { clientId: 1, dueDate: "2026-10-01", lastPaymentDate: "2026-10-15" },
      { clientId: 1, dueDate: "2026-11-01", lastPaymentDate: "2026-10-30" },
    ]);
    expect(lateDays.get(1)).toBe(7);
    const result = forecastCash({ ...base, lateDays, openInvoices: [{ clientId: 1, dueDate: "2026-12-30", issueDate: "2026-12-15", balanceInr: 50_000, gstInr: 0, label: "CT/1" }] });
    expect(result.weeks[0].inflow).toBe(0);
    expect(result.weeks[2].inflow).toBe(50_000);
    expect(result.weeks[0].weekStart).toBe("2026-12-21");
  });

  it("finds the lowest week and the runway", () => {
    const result = forecastCash({
      ...base,
      people: [{ monthlyPayInr: 50_000, startDate: "", endDate: "" }],
      openInvoices: [{ clientId: 2, dueDate: "2027-01-20", issueDate: "2027-01-01", balanceInr: 80_000, gstInr: 0, label: "CT/2" }],
    });
    expect(result.weeks[1].outflow).toBe(50_000);
    expect(result.weeks[1].closing).toBe(50_000);
    expect(result.lowest).toEqual({ weekStart: "2027-02-22", closing: 30_000 });
    expect(result.monthlyBurn).toBe(50_000);
    expect(result.runwayMonths).toBe(2);
    expect(result.weeks[12].closing).toBe(100_000 - 150_000 + 80_000);
  });

  it("has no runway figure when nothing is spent", () => {
    expect(forecastCash(base).runwayMonths).toBeNull();
  });

  it("rolls monthly events, renewals and expense averages", () => {
    expect(monthlyDates(31, "2026-12-22", "2027-02-28")).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
    expect(renewalDates("2027-01-10", "monthly", "2026-12-22", "2027-03-01")).toEqual(["2027-01-10", "2027-02-10"]);
    expect(renewalDates("2026-12-01", "annual", "2026-12-22", "2027-03-01")).toEqual(["2026-12-22"]);
    expect(renewalDates("2027-01-10", "one-off", "2026-12-22", "2027-03-01")).toEqual(["2027-01-10"]);
    expect(trailingMonthlyAverage([{ date: "2026-09-10", amount: 3_000 }, { date: "2026-11-30", amount: 6_000 }, { date: "2026-12-01", amount: 99 }], "2026-12-22")).toBe(3_000);
  });
});
