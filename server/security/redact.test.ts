import { describe, expect, it } from "vitest";
import type { Deal, Project } from "../../shared/os";
import type { DashboardV3 } from "../../shared/reports";
import { redactDashboard, redactState, type StatePayload } from "./redact";

const deal = { id: 1, title: "Big deal", valueInr: 500_000 } as Deal;
const project = {
  id: 2,
  name: "Site",
  budgetInr: 300_000,
  milestones: [{ id: "m1", title: "Design", dueDate: "", status: "Pending", amountInr: 100_000 }],
} as unknown as Project;

const dashboard: DashboardV3 = {
  newLeads: 2,
  openDeals: 3,
  pipelineValue: 900_000,
  weightedPipeline: 300_000,
  wonThisMonth: 1,
  wonValueThisMonth: 500_000,
  activeProjects: 1,
  receivable: 118_000,
  overdueReceivable: 59_000,
  collectedThisMonth: 59_000,
  overdueFollowUps: [deal],
  upcomingMilestones: [{ projectId: 2, projectName: "Site", milestone: project.milestones[0] }],
  overdueInvoices: [{ id: 9 } as DashboardV3["overdueInvoices"][number]],
  recentActivity: [],
  setupWarnings: ["No bank account"],
  myOpenTasks: 4,
  myOverdueTasks: 1,
  dueTasks: [],
  upcomingCalls: [],
  callsToday: 0,
  openChats: 0,
  chatsToday: 0,
  leadsBySource: [],
  expensesThisMonth: 10_000,
  profitThisMonth: 20_000,
  winRate: 50,
  scorecard: [
    { metric: "qualified_conversations", label: "Q", unit: "count", actual: 2, target: 3, progress: 0.67 },
    { metric: "booked_inr", label: "B", unit: "inr", actual: 500_000, target: 1_000_000, progress: 0.5 },
    { metric: "collected_inr", label: "C", unit: "inr", actual: 59_000, target: null, progress: null },
    { metric: "utilisation_pct", label: "U", unit: "pct", actual: 80, target: 100, progress: 0.8 },
  ],
  collectedExGstThisMonth: 50_000,
  payrollThisMonth: 30_000,
  unbilledMilestones: { count: 1, valueInr: 100_000 },
  quotesOut: { count: 2, valueInr: 400_000, expiring: 1 },
  mrrInr: 25_000,
  renewalsDue30: 3,
  paymentDetailsChangedAt: "2026-12-20T10:00:00.000Z",
  lastBackupAt: "2026-12-21T10:00:00.000Z",
};

const moneyKeys = ["receivable", "overdueReceivable", "collectedThisMonth", "collectedExGstThisMonth", "expensesThisMonth", "payrollThisMonth", "profitThisMonth", "mrrInr"] as const;
const dealKeys = ["openDeals", "pipelineValue", "weightedPipeline", "wonThisMonth", "wonValueThisMonth", "winRate"] as const;

describe("redactDashboard", () => {
  it("leaves the owner's dashboard untouched", () => {
    expect(redactDashboard(dashboard, "owner")).toEqual(dashboard);
  });

  it("gives delivery no deal or money fields", () => {
    const d = redactDashboard(dashboard, "delivery");
    [...moneyKeys, ...dealKeys].forEach((key) => expect(d[key]).toBe(0));
    expect(d.overdueFollowUps).toEqual([]);
    expect(d.overdueInvoices).toEqual([]);
    expect(d.quotesOut).toEqual({ count: 0, valueInr: 0, expiring: 0 });
    expect(d.unbilledMilestones.valueInr).toBe(0);
    expect(d.upcomingMilestones[0].milestone.amountInr).toBe(0);
    expect(d.scorecard.map((row) => row.metric)).toEqual(["utilisation_pct"]);
    expect(d.paymentDetailsChangedAt).toBe("");
    expect(d.renewalsDue30).toBe(3);
    expect(JSON.stringify(d)).not.toContain("Big deal");
  });

  it("gives sales deals but no money fields", () => {
    const d = redactDashboard(dashboard, "sales");
    moneyKeys.forEach((key) => expect(d[key]).toBe(0));
    expect(d.pipelineValue).toBe(900_000);
    expect(d.overdueFollowUps).toHaveLength(1);
    expect(d.setupWarnings).toEqual([]);
    expect(d.scorecard.map((row) => row.metric)).toEqual(["qualified_conversations", "booked_inr", "utilisation_pct"]);
    expect(d.renewalsDue30).toBe(0);
    expect(d.lastBackupAt).toBe("");
  });
});

describe("redactState", () => {
  const state: StatePayload = { deals: [deal], clients: [], projects: [project], invoices: [{ id: 9 } as StatePayload["invoices"][number]], settings: {} as StatePayload["settings"] };

  it("zeroes budgets and milestone amounts without the invoices area", () => {
    const s = redactState(state, "delivery");
    expect(s.projects[0].budgetInr).toBe(0);
    expect(s.projects[0].milestones[0].amountInr).toBe(0);
    expect(s.deals).toEqual([]);
    expect(s.invoices).toEqual([]);
    expect(project.budgetInr).toBe(300_000);
  });

  it("keeps everything for admins", () => {
    expect(redactState(state, "admin")).toBe(state);
  });
});
