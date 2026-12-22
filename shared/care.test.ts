import { describe, expect, it } from "vitest";
import {
  addMonths,
  applies,
  careReport,
  complianceDue,
  complianceThreshold,
  dueDateForPeriod,
  effectiveSchedule,
  expenseCategoryFor,
  firstResponseMinutes,
  isBreached,
  median,
  nextRenewalAfter,
  occurrences,
  renewalInput,
  renewalThreshold,
  resolveProfile,
  rollRenewal,
  scheduleInput,
  statusStamps,
  ticketDueBy,
  type ComplianceItem,
  type ComplianceProfile,
  type Ticket,
} from "./care";

const profile = (patch: Partial<ComplianceProfile> = {}): ComplianceProfile => ({
  entityType: "Undecided",
  gstRegistered: false,
  gstScheme: "monthly",
  deductsTds: false,
  advanceTax: "quarterly",
  exportsServices: false,
  ...patch,
});

const item = (patch: Partial<ComplianceItem>): ComplianceItem => ({
  id: 1,
  key: "k",
  name: "Item",
  schedule: { type: "fixed", dates: ["07-31"] },
  appliesWhen: "always",
  active: true,
  leadDays: 7,
  notes: "",
  createdAt: "",
  updatedAt: "",
  ...patch,
});

describe("due-date engine", () => {
  it("monthly: due on the day of the following month", () => {
    const schedule = scheduleInput.parse({ type: "monthly", day: 11 });
    expect(dueDateForPeriod(schedule, "2026-11")).toBe("2026-12-11");
    expect(dueDateForPeriod(schedule, "2026-12")).toBe("2027-01-11");
    expect(occurrences(schedule, "2027-01-01", "2027-03-31").map((o) => o.period)).toEqual(["2026-12", "2027-01", "2027-02"]);
  });

  it("monthly with skipQuarterEnd leaves out Jun, Sep, Dec and Mar periods", () => {
    const schedule = scheduleInput.parse({ type: "monthly", day: 13, skipQuarterEnd: true });
    expect(dueDateForPeriod(schedule, "2026-12")).toBeNull();
    expect(dueDateForPeriod(schedule, "2026-10")).toBe("2026-11-13");
    expect(occurrences(schedule, "2026-10-01", "2027-02-28").map((o) => o.period)).toEqual(["2026-10", "2026-11", "2027-01"]);
  });

  it("quarterly follows Indian FY quarters", () => {
    const schedule = scheduleInput.parse({ type: "quarterly", day: 13 });
    expect(dueDateForPeriod(schedule, "FY26-27-Q1")).toBe("2026-07-13");
    expect(dueDateForPeriod(schedule, "FY26-27-Q3")).toBe("2027-01-13");
    expect(dueDateForPeriod(schedule, "FY26-27-Q4")).toBe("2027-04-13");
    expect(dueDateForPeriod(schedule, "FY26-28-Q1")).toBeNull();
    expect(occurrences(schedule, "2026-07-01", "2027-01-31").map((o) => o.period)).toEqual(["FY26-27-Q1", "FY26-27-Q2", "FY26-27-Q3"]);
  });

  it("fixed: each MM-DD every year, period = the due date", () => {
    const schedule = scheduleInput.parse({ type: "fixed", dates: ["07-31", "10-31", "01-31", "05-31"] });
    expect(occurrences(schedule, "2026-06-01", "2027-06-30").map((o) => o.dueDate)).toEqual(["2026-07-31", "2026-10-31", "2027-01-31", "2027-05-31"]);
    expect(dueDateForPeriod(schedule, "2026-07-31")).toBe("2026-07-31");
    expect(dueDateForPeriod(schedule, "2026-07-30")).toBeNull();
  });

  it("applies the March override for TDS deposits", () => {
    const schedule = scheduleInput.parse({ type: "monthly", day: 7, overrides: { "03": "04-30" } });
    expect(dueDateForPeriod(schedule, "2027-02")).toBe("2027-03-07");
    expect(dueDateForPeriod(schedule, "2027-03")).toBe("2027-04-30");
  });

  it("presumptive advance tax is a single 15 March instalment", () => {
    const advance = item({ appliesWhen: "advance_tax", schedule: { type: "fixed", dates: ["06-15", "09-15", "12-15", "03-15"] } });
    const schedule = effectiveSchedule(advance, profile({ advanceTax: "presumptive" }));
    expect(occurrences(schedule, "2026-04-01", "2027-03-31").map((o) => o.dueDate)).toEqual(["2027-03-15"]);
    expect(occurrences(effectiveSchedule(advance, profile()), "2026-04-01", "2027-03-31")).toHaveLength(4);
  });

  it("clamps day 31 to short months", () => {
    const schedule = scheduleInput.parse({ type: "monthly", day: 31 });
    expect(dueDateForPeriod(schedule, "2027-01")).toBe("2027-02-28");
  });
});

describe("profile applicability", () => {
  it("gates GST items on registration and scheme", () => {
    expect(applies("gst", profile())).toBe(false);
    expect(applies("gst_monthly", profile({ gstRegistered: true }))).toBe(true);
    expect(applies("gst_qrmp", profile({ gstRegistered: true }))).toBe(false);
    expect(applies("gst_qrmp", profile({ gstRegistered: true, gstScheme: "qrmp" }))).toBe(true);
    expect(applies("gst_export", profile({ gstRegistered: true, exportsServices: true }))).toBe(true);
    expect(applies("gst_export", profile({ exportsServices: true }))).toBe(false);
  });

  it("handles TDS, advance tax, company and unknown rules", () => {
    expect(applies("always", profile())).toBe(true);
    expect(applies("tds", profile())).toBe(false);
    expect(applies("tds", profile({ deductsTds: true }))).toBe(true);
    expect(applies("advance_tax", profile({ advanceTax: "none" }))).toBe(false);
    expect(applies("company", profile())).toBe(false);
    expect(applies("company", profile({ entityType: "Private limited company" }))).toBe(true);
    expect(applies("something", profile())).toBe(false);
  });

  it("gstRegistered follows the GSTIN until saved", () => {
    expect(resolveProfile({ ...profile(), gstRegistered: undefined }, true).gstRegistered).toBe(true);
    expect(resolveProfile({ ...profile(), gstRegistered: false }, true).gstRegistered).toBe(false);
  });

  it("builds the due list with filings attached", () => {
    const items = [item({ id: 1, name: "ITR" }), item({ id: 2, name: "GST", appliesWhen: "gst" }), item({ id: 3, name: "Off", active: false })];
    const filings = [{ id: 9, itemId: 1, period: "2027-07-31", dueDate: "2027-07-31", filedOn: "2027-07-20", reference: "ARN1", filedBy: null, createdAt: "" }];
    const due = complianceDue({ items, filings, profile: profile(), from: "2027-01-01", to: "2027-12-31" });
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ name: "ITR", period: "2027-07-31", filing: { reference: "ARN1" } });
  });

  it("alerts at lead days, then 2 days out", () => {
    expect(complianceThreshold("2027-01-20", "2027-01-01", 7)).toBeNull();
    expect(complianceThreshold("2027-01-20", "2027-01-14", 7)).toBe(7);
    expect(complianceThreshold("2027-01-20", "2027-01-19", 7)).toBe(2);
    expect(complianceThreshold("2027-01-20", "2027-01-25", 7)).toBe(2);
    expect(complianceThreshold("2027-01-20", "2027-06-25", 7)).toBeNull();
  });
});

describe("renewals", () => {
  it("rolls monthly, quarterly and annual cycles", () => {
    expect(rollRenewal("2027-01-15", "monthly")).toBe("2027-02-15");
    expect(rollRenewal("2027-01-31", "monthly")).toBe("2027-02-28");
    expect(rollRenewal("2026-11-30", "quarterly")).toBe("2027-02-28");
    expect(rollRenewal("2027-05-01", "annual")).toBe("2028-05-01");
    expect(rollRenewal("2027-05-01", "one-off")).toBe("");
  });

  it("handles 29 February", () => {
    expect(rollRenewal("2028-02-29", "annual")).toBe("2029-02-28");
    expect(addMonths("2027-02-28", 12)).toBe("2028-02-28");
  });

  it("steps from the anchor to the first date after payment", () => {
    expect(nextRenewalAfter("2027-01-10", "annual", "2026-12-28")).toBe("2028-01-10");
    expect(nextRenewalAfter("2025-01-10", "annual", "2026-12-28")).toBe("2027-01-10");
    expect(nextRenewalAfter("2027-01-31", "monthly", "2027-02-27")).toBe("2027-02-28");
    expect(nextRenewalAfter("2027-01-31", "monthly", "2027-02-28")).toBe("2027-03-31");
    expect(nextRenewalAfter("", "monthly", "2027-02-10")).toBe("2027-03-10");
    expect(nextRenewalAfter("2027-01-31", "one-off", "2027-02-28")).toBe("");
  });

  it("alerts 14 days out, then 3 days out", () => {
    expect(renewalThreshold("2027-02-01", "2027-01-01")).toBeNull();
    expect(renewalThreshold("2027-01-15", "2027-01-01")).toBe(14);
    expect(renewalThreshold("2027-01-03", "2027-01-01")).toBe(3);
    expect(renewalThreshold("2026-12-30", "2027-01-01")).toBe(3);
    expect(renewalThreshold("", "2027-01-01")).toBeNull();
  });

  it("picks the expense category and refuses secrets in labels", () => {
    expect(expenseCategoryFor("Domain")).toBe("Hosting & domains");
    expect(expenseCategoryFor("SaaS")).toBe("Software & tools");
    expect(renewalInput.safeParse({ name: "Domain", paymentLabel: "Company card" }).success).toBe(true);
    expect(renewalInput.safeParse({ name: "Domain", paymentLabel: "4111 1111 1111 1111" }).success).toBe(false);
    expect(renewalInput.safeParse({ name: "Domain", url: "javascript:alert(1)" }).success).toBe(false);
  });
});

const ticket = (patch: Partial<Ticket>): Ticket => ({
  id: 1,
  clientId: 1,
  projectId: null,
  carePlanId: 1,
  title: "Fix",
  body: "",
  priority: "Normal",
  status: "Open",
  source: "Manual",
  requesterName: "",
  assignedTo: null,
  minutes: 0,
  log: [],
  openedAt: "2027-01-10T04:00:00.000Z",
  dueBy: "",
  firstResponseAt: "",
  resolvedAt: "",
  updatedAt: "",
  ...patch,
});

describe("tickets and SLA", () => {
  it("due_by = opened + response hours", () => {
    expect(ticketDueBy("2027-01-10T04:00:00.000Z", 24)).toBe("2027-01-11T04:00:00.000Z");
    expect(ticketDueBy("2027-01-10T04:00:00.000Z", 0)).toBe("");
  });

  it("detects breaches", () => {
    const dueBy = "2027-01-11T04:00:00.000Z";
    expect(isBreached(ticket({ dueBy }), "2027-01-11T03:59:00.000Z")).toBe(false);
    expect(isBreached(ticket({ dueBy }), "2027-01-11T04:01:00.000Z")).toBe(true);
    expect(isBreached(ticket({ dueBy, firstResponseAt: "2027-01-10T05:00:00.000Z" }), "2027-02-01T00:00:00.000Z")).toBe(false);
    expect(isBreached(ticket({ dueBy, firstResponseAt: "2027-01-12T05:00:00.000Z" }), "2027-02-01T00:00:00.000Z")).toBe(true);
    expect(isBreached(ticket({}), "2030-01-01T00:00:00.000Z")).toBe(false);
  });

  it("stamps first response when a ticket leaves Open, and resolution", () => {
    const now = "2027-01-10T06:00:00.000Z";
    expect(statusStamps({ status: "Open", firstResponseAt: "", resolvedAt: "" }, "Waiting on client", now)).toEqual({ firstResponseAt: now, resolvedAt: "" });
    expect(statusStamps({ status: "Open", firstResponseAt: "", resolvedAt: "" }, "Open", now)).toEqual({ firstResponseAt: "", resolvedAt: "" });
    expect(statusStamps({ status: "Resolved", firstResponseAt: "a", resolvedAt: "b" }, "Open", now)).toEqual({ firstResponseAt: "a", resolvedAt: "" });
  });

  it("computes median first response", () => {
    expect(median([])).toBeNull();
    expect(median([30, 10, 20])).toBe(20);
    expect(median([10, 20, 31, 41])).toBe(26);
    expect(firstResponseMinutes(ticket({ firstResponseAt: "2027-01-10T05:30:00.000Z" }))).toBe(90);
  });

  it("builds the monthly care report", () => {
    const tickets = [
      ticket({ id: 1, minutes: 30, firstResponseAt: "2027-01-10T04:30:00.000Z", dueBy: "2027-01-11T04:00:00.000Z", status: "Resolved" }),
      ticket({ id: 2, minutes: 45, firstResponseAt: "2027-01-12T04:30:00.000Z", dueBy: "2027-01-11T04:00:00.000Z" }),
      ticket({ id: 3, minutes: 99, openedAt: "2027-02-01T04:00:00.000Z" }),
    ];
    const report = careReport({ id: 7, includedMinutes: 120 }, tickets, "2027-01", "2027-03-01T00:00:00.000Z");
    expect(report).toMatchObject({ planId: 7, ticketCount: 2, resolved: 1, breaches: 1, minutesUsed: 75, minutesIncluded: 120 });
    expect(report.medianFirstResponseMinutes).toBe(1470);
  });

  it("counts the month in IST", () => {
    const late = ticket({ openedAt: "2027-01-31T20:00:00.000Z" }); // 1 Feb 01:30 IST
    expect(careReport({ id: 1, includedMinutes: 0 }, [late], "2027-02", "2027-03-01T00:00:00.000Z").ticketCount).toBe(1);
  });
});
