import { describe, expect, it } from "vitest";
import {
  addMonths,
  domainOf,
  mailtoUrl,
  nextDue,
  planReconcile,
  renderTemplate,
  sequenceByKey,
  sequenceTasks,
  stepOfTask,
  targetInput,
  targetPatchInput,
  templateVars,
  weekStart,
  weeklyCounters,
  whatsappUrl,
  type ReconcileSnapshot,
  type SequenceDef,
} from "./outreach";

const cold = sequenceByKey("cold-3-touch") as SequenceDef;
const after = sequenceByKey("after-delivery") as SequenceDef;

describe("renderTemplate", () => {
  const vars = templateVars({ name: "Asha Rao", company: "Acme", service: "AI agent", bookingLink: "https://x.test/book", senderName: "Chaitanya" });

  it("fills every supported placeholder", () => {
    const out = renderTemplate("Hi {{first_name}} ({{name}}) at {{company}}: {{service}}. Book: {{booking_link}}. {{sender_name}}", vars);
    expect(out).toBe("Hi Asha (Asha Rao) at Acme: AI agent. Book: https://x.test/book. Chaitanya");
  });

  it("blanks unknown placeholders and tolerates spaces and case", () => {
    expect(renderTemplate("A{{ unknown }}B {{ First_Name }}", vars)).toBe("AB Asha");
  });

  it("blanks a missing value", () => {
    expect(renderTemplate("[{{service}}]", templateVars({ name: "", company: "" }))).toBe("[]");
  });
});

describe("mailtoUrl and whatsappUrl", () => {
  it("encodes newlines as CRLF and escapes & and #", () => {
    const url = mailtoUrl("asha@acme.test", "Q&A #1", "Line one\nLine two & more #tag");
    expect(url).toBe("mailto:asha@acme.test?subject=Q%26A%20%231&body=Line%20one%0D%0ALine%20two%20%26%20more%20%23tag");
  });

  it("omits empty parameters", () => {
    expect(mailtoUrl("a@b.test", "", "")).toBe("mailto:a@b.test");
  });

  it("encodes emoji and keeps only phone digits", () => {
    const url = whatsappUrl("+91 98765-43210", "Hi 👋\nthanks & bye");
    expect(url).toBe("https://wa.me/919876543210?text=Hi%20%F0%9F%91%8B%0Athanks%20%26%20bye");
    expect(decodeURIComponent(url.split("text=")[1])).toBe("Hi 👋\nthanks & bye");
  });

  it("lets WhatsApp ask for the contact when there is no number", () => {
    expect(whatsappUrl("", "Hi")).toBe("https://wa.me/?text=Hi");
  });
});

describe("sequenceTasks", () => {
  it("dates the cold sequence at day 0, 4, 11 and 12", () => {
    expect(sequenceTasks(cold, "2026-12-28").map((t) => t.dueDate)).toEqual(["2026-12-28", "2027-01-01", "2027-01-08", "2027-01-09"]);
  });

  it("dates after-delivery at +7, +14, +21, +30, +45", () => {
    expect(sequenceTasks(after, "2026-12-01").map((t) => t.dueDate)).toEqual(["2026-12-08", "2026-12-15", "2026-12-22", "2026-12-31", "2027-01-15"]);
  });

  it("drops steps before notBefore", () => {
    expect(sequenceTasks(after, "2026-11-20", "2026-12-11").map((t) => t.step)).toEqual([2, 3, 4]);
  });

  it("finds the step of a finished task by title, then by position", () => {
    expect(stepOfTask(after, "Ask for a referral", 0, 1)?.logKind).toBe("referral_ask");
    expect(stepOfTask(after, "renamed", 2, 5)?.logKind).toBe("referral_ask");
    expect(stepOfTask(after, "renamed", 2, 3)).toBeUndefined();
  });
});

describe("nextDue", () => {
  it("clamps 31 Jan + monthly to the end of February", () => {
    expect(nextDue("2027-01-31", "monthly", "2027-01-01")).toBe("2027-02-28");
    expect(nextDue("2028-01-31", "monthly", "2028-01-01")).toBe("2028-02-29");
  });

  it("adds three months for quarterly, crossing the year", () => {
    expect(nextDue("2026-11-30", "quarterly", "2026-11-01")).toBe("2027-02-28");
    expect(nextDue("2026-12-15", "quarterly", "2026-12-01")).toBe("2027-03-15");
  });

  it("adds a week, and counts from today without a due date", () => {
    expect(nextDue("2026-12-29", "weekly", "2026-12-22")).toBe("2027-01-05");
    expect(nextDue("", "weekly", "2026-12-22")).toBe("2026-12-29");
    expect(nextDue("2026-12-22", "", "2026-12-22")).toBe("");
  });

  it("addMonths keeps a day that exists", () => {
    expect(addMonths("2026-03-15", 1)).toBe("2026-04-15");
  });
});

describe("planReconcile", () => {
  const today = "2026-12-22";
  const base: ReconcileSnapshot = { runs: [], projects: [], clients: [], deals: [], leads: [] };
  const run = (over: Partial<ReconcileSnapshot["runs"][number]>) => ({ id: 1, sequenceKey: "cold-3-touch", entity: "client" as const, entityId: 1, startedAt: "2026-12-01T00:00:00Z", stoppedAt: "", openTasks: 2, ...over });

  it("starts after-delivery for projects delivered in the last 45 days without a run", () => {
    const plan = planReconcile(
      {
        ...base,
        projects: [
          { id: 1, clientId: 9, status: "Delivered", deliveredAt: "2026-12-20T10:00:00Z" },
          { id: 2, clientId: 9, status: "Delivered", deliveredAt: "2026-10-01T10:00:00Z" },
          { id: 3, clientId: 9, status: "Delivered", deliveredAt: "2026-12-10T10:00:00Z" },
          { id: 4, clientId: 9, status: "Active", deliveredAt: "" },
        ],
        clients: [{ id: 9, stage: "Client", outreachStatus: "", lastTouchAt: "2026-12-20T00:00:00Z", createdAt: "2026-01-01T00:00:00Z" }],
        runs: [run({ id: 5, sequenceKey: "after-delivery", entity: "project", entityId: 3, stoppedAt: "2026-12-15T00:00:00Z" })],
      },
      today,
    );
    expect(plan.start).toEqual([{ key: "after-delivery", entity: "project", entityId: 1, anchor: "2026-12-20" }]);
  });

  it("starts reactivation only for quiet clients with no live project and no recent run", () => {
    const quiet = { stage: "Client", outreachStatus: "", lastTouchAt: "2026-08-01T00:00:00Z", createdAt: "2026-01-01T00:00:00Z" };
    const plan = planReconcile(
      {
        ...base,
        clients: [
          { id: 1, ...quiet },
          { id: 2, ...quiet },
          { id: 3, ...quiet },
          { id: 4, ...quiet, lastTouchAt: "2026-12-01T00:00:00Z" },
          { id: 5, ...quiet, stage: "Target" },
          { id: 6, ...quiet, lastTouchAt: "", createdAt: "2026-02-01T00:00:00Z" },
        ],
        projects: [{ id: 1, clientId: 2, status: "Active", deliveredAt: "" }],
        runs: [run({ id: 7, sequenceKey: "reactivate-90", entityId: 3, startedAt: "2026-11-01T00:00:00Z", stoppedAt: "2026-11-02T00:00:00Z" })],
      },
      today,
    );
    expect(plan.start.map((s) => s.entityId)).toEqual([1, 6]);
    expect(plan.start[0]).toMatchObject({ key: "reactivate-90", anchor: today });
  });

  it("stops cold runs on reply, disqualification or a deal past Lead", () => {
    const target = { stage: "Target", lastTouchAt: "", createdAt: "2026-12-01T00:00:00Z" };
    const plan = planReconcile(
      {
        ...base,
        clients: [
          { id: 1, outreachStatus: "Replied", ...target },
          { id: 2, outreachStatus: "Disqualified", ...target },
          { id: 3, outreachStatus: "Contacted", ...target },
          { id: 4, outreachStatus: "Contacted", ...target },
        ],
        deals: [
          { id: 10, clientId: 3, stage: "Discovery" },
          { id: 11, clientId: 4, stage: "Lead" },
        ],
        runs: [1, 2, 3, 4].map((id) => run({ id, entityId: id })),
      },
      today,
    );
    expect(plan.stop).toEqual([
      { runId: 1, reason: "Replied" },
      { runId: 2, reason: "Disqualified" },
      { runId: 3, reason: "Deal in progress" },
    ]);
  });

  it("stops lead runs when the lead is closed, and cleans up finished or orphaned runs", () => {
    const plan = planReconcile(
      {
        ...base,
        leads: [{ id: 1, status: "Closed" }, { id: 2, status: "New" }],
        clients: [{ id: 5, stage: "Client", outreachStatus: "", lastTouchAt: today, createdAt: today }],
        runs: [
          run({ id: 1, entity: "lead", entityId: 1 }),
          run({ id: 2, entity: "lead", entityId: 2 }),
          run({ id: 3, sequenceKey: "reactivate-90", entity: "client", entityId: 5, openTasks: 0 }),
          run({ id: 4, sequenceKey: "after-delivery", entity: "project", entityId: 99 }),
          run({ id: 5, entity: "lead", entityId: 1, stoppedAt: "2026-12-02T00:00:00Z" }),
        ],
      },
      today,
    );
    expect(plan.stop).toEqual([
      { runId: 1, reason: "Lead closed" },
      { runId: 3, reason: "Completed" },
      { runId: 4, reason: "Record deleted" },
    ]);
  });
});

describe("targets", () => {
  it("derives the domain from the website, else a work email, never free mail", () => {
    expect(domainOf("https://www.Acme.in/about", "")).toBe("acme.in");
    expect(domainOf("", "asha@acme.co.uk")).toBe("acme.co.uk");
    expect(domainOf("", "asha@gmail.com")).toBe("");
    expect(domainOf("not a site", "x@yahoo.co.in")).toBe("");
  });

  it("validates a new target and leaves a patch partial", () => {
    expect(targetInput.parse({ company: "Acme" })).toMatchObject({ outreachStatus: "Researched", country: "IN", warmth: 0, force: false });
    expect(() => targetInput.parse({ company: "Acme", warmth: 11 })).toThrow();
    expect(targetPatchInput.parse({ outreachStatus: "Replied" })).toEqual({ outreachStatus: "Replied" });
  });

  it("counts the week from Monday and the reply rate over every reached account", () => {
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
    const counters = weeklyCounters(
      [
        { stage: "Target", outreachStatus: "Researched", researchedOn: "2026-12-21", createdAt: "2026-12-21T00:00:00Z" },
        { stage: "Target", outreachStatus: "Contacted", researchedOn: "", createdAt: "2026-12-22T05:00:00Z" },
        { stage: "Target", outreachStatus: "Contacted", researchedOn: "2026-12-10", createdAt: "2026-12-10T00:00:00Z" },
        { stage: "Prospect", outreachStatus: "Replied", researchedOn: "2026-12-01", createdAt: "2026-12-01T00:00:00Z" },
      ],
      [
        { clientId: 2, at: "2026-12-22T06:00:00Z" },
        { clientId: 2, at: "2026-12-22T07:00:00Z" },
        { clientId: 3, at: "2026-12-20T19:00:00Z" },
        { clientId: 4, at: "2026-12-20T18:00:00Z" },
      ],
      "2026-12-22",
    );
    // Monday 00:00 IST is Sunday 18:30 UTC: client 3 counts, client 4 does not.
    expect(counters).toMatchObject({ weekStart: "2026-12-21", researched: 2, contacted: 2, replied: 1, reached: 3, replyRate: 33.3 });
  });
});
