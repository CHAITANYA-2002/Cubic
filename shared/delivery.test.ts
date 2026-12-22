import { describe, expect, it } from "vitest";
import {
  addDays,
  applyChangeRequest,
  canSignOff,
  changeTransitionError,
  checklistItemInput,
  defaultChecklists,
  gateApplies,
  isoWeek,
  isSilent,
  keepMoneyFields,
  kickoffGate,
  looksLikeSecret,
  MAX_MILESTONES,
  overdueOwed,
  pauseForOverdue,
  projectMoney,
  seedChecklists,
  silentDays,
  type ProjectMoneyInput,
} from "./delivery";
import { projectInput, type Milestone } from "./os";

describe("defaultChecklists", () => {
  it("seeds every section from the delivery playbook", () => {
    const lists = defaultChecklists();
    expect(Object.keys(lists)).toEqual(["kickoff", "clientOwes", "dod", "handover", "close"]);
    expect(lists.kickoff.slice(0, 2).map((i) => i.id)).toEqual(["sow", "deposit"]);
    expect(lists.dod).toHaveLength(9);
    expect(lists.dod.map((i) => i.label)).toContain("Works on mobile, tested at 375px width");
    expect(lists.close.map((i) => i.id)).toContain("final-invoice");
    expect(Object.values(lists).flat().every((i) => i.done === false)).toBe(true);
  });

  it("returns fresh objects each time", () => {
    const a = defaultChecklists();
    a.kickoff[0].done = true;
    expect(defaultChecklists().kickoff[0].done).toBe(false);
  });
});

describe("seedChecklists", () => {
  it("fills missing sections and keeps stored ones, even when emptied", () => {
    const seeded = seedChecklists({ kickoff: [{ id: "x", label: "Custom", done: true }], dod: [] });
    expect(seeded.kickoff).toEqual([{ id: "x", label: "Custom", done: true }]);
    expect(seeded.dod).toEqual([]);
    expect(seeded.close.length).toBeGreaterThan(0);
  });

  it("treats a stored array or null as empty", () => {
    expect(seedChecklists([])).toEqual(defaultChecklists());
    expect(seedChecklists(null)).toEqual(defaultChecklists());
  });
});

describe("kickoffGate", () => {
  const tick = (ids: string[]) => ({ kickoff: defaultChecklists().kickoff.map((i) => ({ ...i, done: ids.includes(i.id) })) });

  it("refuses until the SOW and the deposit are ticked", () => {
    expect(kickoffGate({}, false)).toEqual({ ok: false, missing: ["Signed SOW received", "Deposit received"] });
    expect(kickoffGate(tick(["sow"]), false)).toEqual({ ok: false, missing: ["Deposit received"] });
    expect(kickoffGate(tick(["sow", "deposit"]), false)).toEqual({ ok: true, missing: [] });
  });

  it("passes as soon as any payment exists", () => {
    expect(kickoffGate({}, true)).toEqual({ ok: true, missing: [] });
  });

  it("applies only to Planning (or a new project) moving to Active", () => {
    expect(gateApplies("Planning", "Active")).toBe(true);
    expect(gateApplies(null, "Active")).toBe(true);
    expect(gateApplies("On hold", "Active")).toBe(false);
    expect(gateApplies("Planning", "On hold")).toBe(false);
  });
});

describe("looksLikeSecret and checklist items", () => {
  it("flags keys and random tokens but not links or names", () => {
    expect(looksLikeSecret("sk-live-abc123")).toBe(true);
    expect(looksLikeSecret("password: hunter2")).toBe(true);
    expect(looksLikeSecret("x9Fk2LmQ7pR4tV8wZ1bN3c")).toBe(true);
    expect(looksLikeSecret("https://github.com/acme/site-repository-2026")).toBe(false);
    expect(looksLikeSecret("1Password: Acme / Vercel")).toBe(false);
    expect(looksLikeSecret("")).toBe(false);
  });

  it("rejects an item whose reference looks like a secret", () => {
    expect(() => checklistItemInput.parse({ id: "env", label: "Env", ref: "ghp_abcdefghijklmnop" })).toThrow();
    expect(checklistItemInput.parse({ id: "env", label: "Env", ref: "Bitwarden: Acme env" }).ref).toBe("Bitwarden: Acme env");
  });
});

describe("keepMoneyFields", () => {
  it("keeps the stored budget and milestone amounts for roles without money access", () => {
    const previous = { budgetInr: 90000, currency: "INR" as const, milestones: [{ id: "m1", title: "Design", dueDate: "", status: "Pending", amountInr: 30000 } as Milestone] };
    const next = projectInput.parse({
      clientId: 1,
      name: "Site",
      budgetInr: 0,
      milestones: [{ id: "m1", title: "Design v2", amountInr: 0 }, { id: "m2", title: "New", amountInr: 5000 }],
    });
    const kept = keepMoneyFields(previous, next);
    expect(kept.budgetInr).toBe(90000);
    expect(kept.milestones.map((m) => [m.title, m.amountInr])).toEqual([["Design v2", 30000], ["New", 0]]);
  });

  it("keeps the stored currency so amounts cannot be re-denominated", () => {
    const previous = { budgetInr: 500000, currency: "INR" as const, milestones: [] as Milestone[] };
    const next = projectInput.parse({ clientId: 1, name: "Site", currency: "USD", budgetInr: 500000 });
    expect(keepMoneyFields(previous, next).currency).toBe("INR");
  });
});

describe("change requests", () => {
  const project = { milestones: [] as Milestone[], budgetInr: 100000, dueDate: "2027-01-10" };
  const change = { id: 7, title: "Blog section", extraDays: 5, amount: 20000 };

  it("adds a milestone, raises the budget and moves the due date", () => {
    const result = applyChangeRequest(project, change);
    expect(result.applied).toBe(true);
    expect(result.budgetInr).toBe(120000);
    expect(result.dueDate).toBe("2027-01-15");
    expect(result.milestones).toEqual([{ id: "cr-7", title: "Change: Blog section", dueDate: "2027-01-15", status: "Pending", amountInr: 20000 }]);
    expect(project.milestones).toHaveLength(0);
  });

  it("is idempotent", () => {
    const once = applyChangeRequest(project, change);
    const twice = applyChangeRequest(once, change);
    expect(twice.applied).toBe(false);
    expect(twice.budgetInr).toBe(120000);
    expect(twice.milestones).toHaveLength(1);
  });

  it("leaves an undated project undated", () => {
    expect(applyChangeRequest({ ...project, dueDate: "" }, change).dueDate).toBe("");
  });

  it("refuses past the milestone limit", () => {
    const full = Array.from({ length: MAX_MILESTONES }, (_, i) => ({ id: `m${i}`, title: "x", dueDate: "", status: "Pending", amountInr: 0 }) as Milestone);
    expect(() => applyChangeRequest({ ...project, milestones: full }, change)).toThrow();
  });

  it("allows only forward status moves", () => {
    expect(changeTransitionError("Draft", "Sent")).toBeNull();
    expect(changeTransitionError("Sent", "Approved")).toBeNull();
    expect(changeTransitionError("Draft", "Approved")).toBeNull();
    expect(changeTransitionError("Approved", "Sent")).not.toBeNull();
    expect(changeTransitionError("Rejected", "Approved")).not.toBeNull();
    expect(changeTransitionError("Sent", "Draft")).not.toBeNull();
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("milestone sign-off", () => {
  it("is offered only for done milestones not yet approved", () => {
    expect(canSignOff({ status: "Done" }, false)).toBe(true);
    expect(canSignOff({ status: "Done" }, true)).toBe(false);
    expect(canSignOff({ status: "In progress" }, false)).toBe(false);
  });
});

describe("projectMoney", () => {
  const base: ProjectMoneyInput = {
    currency: "INR",
    fxToInr: 1,
    budget: 100000,
    approvedChanges: 20000,
    invoiced: 60000,
    collected: 50000,
    expensesInr: 10000,
    minutes: 40 * 60,
    estimatedHours: 50,
    hourlyCostInr: 1000,
  };

  it("computes margin, effective rate and hours used", () => {
    const money = projectMoney(base);
    expect(money).toMatchObject({ totalValue: 120000, outstanding: 10000, hours: 40, internalCostInr: 40000, totalValueInr: 120000, marginInr: 70000, hoursUsedPct: 80 });
    expect(money.marginPct).toBe(58.3);
    expect(money.effectiveRateInr).toBe(2750);
  });

  it("has no effective rate with zero hours", () => {
    const money = projectMoney({ ...base, minutes: 0 });
    expect(money.effectiveRateInr).toBeNull();
    expect(money.internalCostInr).toBe(0);
  });

  it("converts a foreign project and refuses to guess a missing rate", () => {
    expect(projectMoney({ ...base, currency: "USD", fxToInr: 85 }).totalValueInr).toBe(120000 * 85);
    const missing = projectMoney({ ...base, currency: "USD", fxToInr: 0 });
    expect(missing).toMatchObject({ missingRate: true, totalValueInr: null, marginInr: null, marginPct: null, effectiveRateInr: null });
  });

  it("flags a missing hourly cost and a missing estimate", () => {
    const money = projectMoney({ ...base, hourlyCostInr: 0, estimatedHours: 0 });
    expect(money.missingHourlyCost).toBe(true);
    expect(money.hoursUsedPct).toBeNull();
  });
});

describe("silentDays", () => {
  const project = { status: "Active" as const, startDate: "2026-12-01", createdAt: "2026-11-30T10:00:00Z", updates: [] as Array<{ id: string; date: string; text: string; visibleToClient: boolean }> };

  it("counts from the last client-visible update", () => {
    const updates = [
      { id: "a", date: "2026-12-10", text: "x", visibleToClient: true },
      { id: "b", date: "2026-12-20", text: "internal", visibleToClient: false },
    ];
    expect(silentDays({ ...project, updates }, "2026-12-22")).toBe(12);
    expect(isSilent(12)).toBe(true);
  });

  it("falls back to the start date and ignores inactive projects", () => {
    expect(silentDays(project, "2026-12-05")).toBe(4);
    expect(isSilent(4)).toBe(false);
    expect(silentDays({ ...project, status: "Planning" as const }, "2026-12-22")).toBeNull();
  });
});

describe("isoWeek", () => {
  it("follows ISO 8601 across the year boundary", () => {
    expect(isoWeek("2026-12-22")).toBe("2026-W52");
    expect(isoWeek("2027-01-01")).toBe("2026-W53");
    expect(isoWeek("2027-01-04")).toBe("2027-W01");
  });
});

describe("client owes and pause flag", () => {
  it("lists open owed items past their due date", () => {
    const lists = {
      clientOwes: [
        { id: "a", label: "Copy", done: false, due: "2026-12-01" },
        { id: "b", label: "Logo", done: true, due: "2026-12-01" },
        { id: "c", label: "Photos", done: false, due: "2027-01-01" },
        { id: "d", label: "Access", done: false },
      ],
    };
    expect(overdueOwed(lists, "2026-12-22").map((i) => i.id)).toEqual(["a"]);
  });

  it("pauses work once an invoice is 15 or more days overdue", () => {
    expect(pauseForOverdue(["2026-12-07"], "2026-12-22")).toBe(true);
    expect(pauseForOverdue(["2026-12-08"], "2026-12-22")).toBe(false);
    expect(pauseForOverdue(["", "2026-12-20"], "2026-12-22")).toBe(false);
  });
});
