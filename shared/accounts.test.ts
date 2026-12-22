import { describe, expect, it } from "vitest";
import {
  accountCsvRows,
  accountDomain,
  daysInStage,
  dealCsvRows,
  dealMoney,
  emailDomain,
  healthOf,
  isDormant,
  isFreeMail,
  isResponseKind,
  isStaleInStage,
  leadCloseRule,
  matchAccount,
  mergeLeadFields,
  nextStageRules,
  overCapacity,
  phoneDigits,
  phoneKey,
  possibleDuplicates,
  sortByHealth,
  stageAfterQualify,
  stageAfterWin,
  stageCheckOnCreate,
  toInrValue,
  trailingWinRate,
  websiteDomain,
  type AccountRow,
  type StageMove,
} from "./accounts";
import { CLIENT_DEFAULTS, type Deal } from "./os";

describe("emailDomain and isFreeMail", () => {
  it("extracts a lower-cased domain", () => {
    expect(emailDomain("Jane@Acme.IN")).toBe("acme.in");
    expect(emailDomain(" a@b.co.uk ")).toBe("b.co.uk");
    expect(emailDomain("no-at-sign")).toBe("");
    expect(emailDomain("@acme.in")).toBe("");
    expect(emailDomain("x@localhost")).toBe("");
  });

  it.each(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "proton.me", "protonmail.com", "rediffmail.com", "live.com", "yahoo.co.in"])(
    "treats %s as a personal mailbox",
    (domain) => {
      expect(isFreeMail(domain)).toBe(true);
      expect(isFreeMail(`someone@${domain.toUpperCase()}`)).toBe(true);
    },
  );

  it("treats company domains as business mail", () => {
    expect(isFreeMail("acme.in")).toBe(false);
    expect(isFreeMail("ops@acme.in")).toBe(false);
  });
});

describe("websiteDomain and accountDomain", () => {
  it("strips scheme, www and path", () => {
    expect(websiteDomain("https://www.Acme.in/about?x=1")).toBe("acme.in");
    expect(websiteDomain("acme.co.uk")).toBe("acme.co.uk");
    expect(websiteDomain("not a site")).toBe("");
  });

  it("prefers the website, then a business email, never a free mailbox", () => {
    expect(accountDomain({ email: "a@other.com", website: "acme.in" })).toBe("acme.in");
    expect(accountDomain({ email: "a@acme.in" })).toBe("acme.in");
    expect(accountDomain({ email: "a@gmail.com" })).toBe("");
  });
});

describe("phoneKey", () => {
  it("keeps the last 10 digits so formats match", () => {
    expect(phoneKey("+91 98765 43210")).toBe("9876543210");
    expect(phoneKey("098765-43210")).toBe("9876543210");
    expect(phoneKey("(987) 654.3210")).toBe("9876543210");
  });

  it("ignores numbers too short to trust", () => {
    expect(phoneKey("12345")).toBe("");
    expect(phoneKey("")).toBe("");
  });

  it("stores digits only", () => {
    expect(phoneDigits("+44 (20) 7946-0958")).toBe("442079460958");
  });
});

describe("matchAccount", () => {
  const accounts = [
    { id: 3, name: "Jane", company: "Acme Logistics", domain: "acme.in" },
    { id: 5, name: "Ravi", company: "Beta Labs", domain: "beta.io" },
    { id: 4, name: "Old", company: "acme logistics", domain: "" },
  ];
  const contacts = [
    { id: 11, clientId: 5, email: "jane@acme.in" },
    { id: 12, clientId: 3, email: "ops@acme.in" },
  ];

  it("matches a contact email first, even over the domain", () => {
    expect(matchAccount({ email: "JANE@acme.in", company: "" }, { contacts, accounts })).toEqual({ by: "contact", clientId: 5, contactId: 11 });
  });

  it("then the company domain", () => {
    expect(matchAccount({ email: "new@acme.in", company: "Something else" }, { contacts, accounts })).toEqual({ by: "domain", clientId: 3 });
  });

  it("then the exact company name (case and spacing ignored, lowest id)", () => {
    expect(matchAccount({ email: "x@gmail.com", company: " Acme   Logistics " }, { contacts, accounts })).toEqual({ by: "company", clientId: 3 });
  });

  it("never matches on a free-mail domain", () => {
    const withGmail = [...accounts, { id: 9, name: "G", company: "G", domain: "gmail.com" }];
    expect(matchAccount({ email: "x@gmail.com", company: "" }, { contacts, accounts: withGmail })).toEqual({ by: "create" });
  });

  it("creates when nothing matches", () => {
    expect(matchAccount({ email: "", company: "" }, { contacts, accounts })).toEqual({ by: "create" });
  });
});

describe("account stage moves", () => {
  it("qualifying turns a Target into a Prospect only", () => {
    expect(stageAfterQualify("Target")).toBe("Prospect");
    expect(stageAfterQualify("Client")).toBe("Client");
    expect(stageAfterQualify("Churned")).toBe("Churned");
  });

  it("winning makes Targets and Prospects Clients", () => {
    expect(stageAfterWin("Prospect")).toBe("Client");
    expect(stageAfterWin("Target")).toBe("Client");
    expect(stageAfterWin("Partner")).toBe("Partner");
  });
});

describe("nextStageRules", () => {
  const at = "2026-12-22T10:00:00.000Z";
  const base: StageMove = { from: "Proposal", to: "Negotiation", lostReasonCode: "", hasProject: false, at, previous: { wonAt: "", lostAt: "", stageChangedAt: "2026-12-01T00:00:00.000Z" } };

  it("stamps a normal move", () => {
    expect(nextStageRules(base)).toEqual({ ok: true, moved: true, stamps: { stageChangedAt: at, lostAt: "", wonAt: "" } });
  });

  it("keeps the stamps when the stage does not change", () => {
    expect(nextStageRules({ ...base, to: "Proposal" })).toEqual({ ok: true, moved: false, stamps: base.previous });
  });

  it("returns only the stamp fields when given a whole deal, so edits are not overwritten", () => {
    // The PATCH route passes the full previous deal and spreads `stamps` last.
    const previous = { ...base.previous, title: "Old title", currency: "INR", valueForeign: 0 };
    const result = nextStageRules({ ...base, to: "Proposal", previous });
    expect(result).toEqual({ ok: true, moved: false, stamps: base.previous });
  });

  it("allows Won only through the win flow", () => {
    expect(nextStageRules({ ...base, to: "Won" })).toMatchObject({ ok: false, status: 409, code: "use_win" });
    expect(nextStageRules({ ...base, to: "Won", viaWin: true })).toMatchObject({ ok: true, stamps: { wonAt: at, lostAt: "", stageChangedAt: at } });
  });

  it("needs a reason code for Lost", () => {
    expect(nextStageRules({ ...base, to: "Lost" })).toMatchObject({ ok: false, status: 400, code: "lost_reason" });
    expect(nextStageRules({ ...base, to: "Lost", lostReasonCode: "Price" })).toMatchObject({ ok: true, stamps: { lostAt: at } });
  });

  it("clears lost_at when a lost deal reopens", () => {
    const reopened = nextStageRules({ ...base, from: "Lost", to: "Discovery", previous: { wonAt: "", lostAt: "2026-11-01T00:00:00.000Z", stageChangedAt: "2026-11-01T00:00:00.000Z" } });
    expect(reopened).toMatchObject({ ok: true, stamps: { lostAt: "", stageChangedAt: at } });
  });

  it("locks a won deal with a project but frees one marked Won by the old dropdown", () => {
    const won = { ...base, from: "Won" as const, to: "Negotiation" as const, previous: { wonAt: "2026-11-01T00:00:00.000Z", lostAt: "", stageChangedAt: "2026-11-01T00:00:00.000Z" } };
    expect(nextStageRules({ ...won, hasProject: true })).toMatchObject({ ok: false, code: "won_locked" });
    expect(nextStageRules(won)).toMatchObject({ ok: true, stamps: { wonAt: "" } });
  });
});

describe("stageCheckOnCreate", () => {
  it("refuses a new deal straight into Won and Lost without a code", () => {
    expect(stageCheckOnCreate("Won", "")).toMatchObject({ code: "use_win", status: 409 });
    expect(stageCheckOnCreate("Lost", "")).toMatchObject({ code: "lost_reason", status: 400 });
    expect(stageCheckOnCreate("Lost", "Price")).toBeNull();
    expect(stageCheckOnCreate("Lead", "")).toBeNull();
  });
});

describe("daysInStage", () => {
  const now = new Date("2026-12-22T12:00:00.000Z");

  it("counts whole days from the stage change, else from creation", () => {
    expect(daysInStage({ stageChangedAt: "2026-12-07T12:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z" }, now)).toBe(15);
    expect(daysInStage({ stageChangedAt: "", createdAt: "2026-12-20T13:00:00.000Z" }, now)).toBe(1);
    expect(daysInStage({ stageChangedAt: "2026-12-23T00:00:00.000Z", createdAt: "" }, now)).toBe(0);
  });

  it("flags open deals after 14 days only", () => {
    expect(isStaleInStage({ stage: "Proposal", stageChangedAt: "2026-12-08T11:00:00.000Z", createdAt: "" }, now)).toBe(false);
    expect(isStaleInStage({ stage: "Proposal", stageChangedAt: "2026-12-07T11:00:00.000Z", createdAt: "" }, now)).toBe(true);
    expect(isStaleInStage({ stage: "Won", stageChangedAt: "2026-01-01T00:00:00.000Z", createdAt: "" }, now)).toBe(false);
  });
});

describe("toInrValue and dealMoney", () => {
  it("rounds to whole rupees", () => {
    expect(toInrValue(1200, 83.456)).toBe(100147);
  });

  it("refuses an unset rate", () => {
    expect(() => toInrValue(1000, 0)).toThrow(/exchange rate/);
    expect(() => toInrValue(1000, Number.NaN)).toThrow();
  });

  it("keeps INR deals as they are and snapshots the rate for others", () => {
    expect(dealMoney({ currency: "INR", valueInr: 50000, valueForeign: 999 }, 0)).toEqual({ valueInr: 50000, valueForeign: 0, fxToInr: 1 });
    expect(dealMoney({ currency: "USD", valueInr: 1, valueForeign: 2000 }, 84)).toEqual({ valueInr: 168000, valueForeign: 2000, fxToInr: 84 });
    expect(() => dealMoney({ currency: "GBP", valueInr: 0, valueForeign: 10 }, 0)).toThrow();
  });
});

describe("trailingWinRate", () => {
  const rows = [
    { stage: "Won" as const, wonAt: "2026-12-01T00:00:00.000Z", lostAt: "" },
    { stage: "Won" as const, wonAt: "2026-06-01T00:00:00.000Z", lostAt: "" },
    { stage: "Lost" as const, wonAt: "", lostAt: "2026-11-15T00:00:00.000Z" },
    { stage: "Lost" as const, wonAt: "", lostAt: "2026-10-01T00:00:00.000Z" },
    { stage: "Proposal" as const, wonAt: "", lostAt: "" },
  ];

  it("counts only deals closed in the last 90 days", () => {
    expect(trailingWinRate(rows, "2026-12-22")).toEqual({ won: 1, lost: 2, rate: 33 });
  });

  it("is zero with nothing closed", () => {
    expect(trailingWinRate([], "2026-12-22")).toEqual({ won: 0, lost: 0, rate: 0 });
  });

  it("asks for confirmation at two active projects", () => {
    expect(overCapacity(1)).toBe(false);
    expect(overCapacity(2)).toBe(true);
  });
});

describe("account health", () => {
  const today = "2026-12-22";
  const row = (lastTouchAt: string, extra: Partial<{ openDeals: number; activeProjects: number; createdAt: string }> = {}) => ({
    lastTouchAt,
    createdAt: "2025-01-01T00:00:00.000Z",
    openDeals: 0,
    activeProjects: 0,
    ...extra,
  });

  it("is dormant after 90 days without a touch", () => {
    expect(isDormant(row("2026-09-01T00:00:00.000Z"), today)).toBe(true);
    expect(isDormant(row("2026-10-01T00:00:00.000Z"), today)).toBe(false);
    expect(isDormant(row("", { createdAt: "2026-12-20T00:00:00.000Z" }), today)).toBe(false);
  });

  it("grades active, quiet and dormant", () => {
    expect(healthOf(row("2026-12-10T00:00:00.000Z"), today)).toBe("active");
    expect(healthOf(row("2026-10-10T00:00:00.000Z"), today)).toBe("quiet");
    expect(healthOf(row(""), today)).toBe("dormant");
    expect(healthOf(row("", { activeProjects: 1 }), today)).toBe("active");
  });

  it("sorts the least healthy first without mutating the input", () => {
    const input = [row("2026-12-10T00:00:00.000Z"), row("2026-01-01T00:00:00.000Z"), row("2026-10-10T00:00:00.000Z"), row("2026-02-01T00:00:00.000Z")];
    const sorted = sortByHealth(input, today);
    expect(sorted.map((r) => r.lastTouchAt.slice(0, 7))).toEqual(["2026-01", "2026-02", "2026-10", "2026-12"]);
    expect(input[0].lastTouchAt.slice(0, 7)).toBe("2026-12");
  });
});

describe("lead dedupe and merge", () => {
  it("finds open leads with the same email or phone", () => {
    const leads = [
      { id: 1, email: "a@acme.in", phone: "", status: "New" },
      { id: 2, email: "A@ACME.IN", phone: "", status: "Contacted" },
      { id: 3, email: "", phone: "+91 98765 43210", status: "New" },
      { id: 4, email: "other@x.com", phone: "09876543210", status: "New" },
      { id: 5, email: "a@acme.in", phone: "", status: "Closed" },
    ];
    const dupes = possibleDuplicates(leads);
    expect(dupes.get(1)).toBe(2);
    expect(dupes.get(2)).toBe(1);
    expect(dupes.get(3)).toBe(4);
    expect(dupes.has(5)).toBe(false);
  });

  it("fills blank fields and appends notes", () => {
    const into = { email: "a@acme.in", phone: "", company: "", service: "Web", budget: "", notes: "Keen", clientId: null, contactId: 4, referredByClientId: null, firstResponseAt: "2026-12-10T00:00:00.000Z" };
    const from = { email: "b@acme.in", phone: "98765 43210", company: "Acme", service: "AI", budget: "5L", notes: "Asked twice", clientId: 7, contactId: 9, referredByClientId: null, firstResponseAt: "2026-12-05T00:00:00.000Z" };
    expect(mergeLeadFields(into, from)).toEqual({
      phone: "98765 43210",
      company: "Acme",
      budget: "5L",
      clientId: 7,
      notes: "Keen\n\nAsked twice",
      firstResponseAt: "2026-12-05T00:00:00.000Z",
    });
  });

  it("returns nothing to change when the survivor already has everything", () => {
    const full = { email: "a", phone: "1", company: "c", service: "s", budget: "b", notes: "n", clientId: 1, contactId: 1, referredByClientId: 1, firstResponseAt: "2026-01-01" };
    expect(mergeLeadFields(full, { ...full, notes: "n", firstResponseAt: "2026-02-01" })).toEqual({});
  });
});

describe("leadCloseRule", () => {
  const open = { status: "Contacted" as const, closeReason: "", closeNote: "" };

  it("needs a reason to close", () => {
    expect(leadCloseRule(open, { status: "Closed" })).toEqual({ ok: false, message: expect.stringMatching(/reason/) });
    expect(leadCloseRule(open, { status: "Closed", closeReason: "Spam", closeNote: "bot" })).toEqual({ ok: true, fields: { status: "Closed", closeReason: "Spam", closeNote: "bot" } });
  });

  it("clears the reason when a closed lead reopens", () => {
    expect(leadCloseRule({ status: "Closed", closeReason: "No response", closeNote: "x" }, { status: "New" })).toEqual({ ok: true, fields: { status: "New", closeReason: "", closeNote: "" } });
  });

  it("lets a lead closed before reasons existed be edited", () => {
    expect(leadCloseRule({ status: "Closed", closeReason: "", closeNote: "" }, {})).toMatchObject({ ok: true, fields: { status: "Closed", closeReason: "" } });
    expect(leadCloseRule({ status: "Closed", closeReason: "", closeNote: "" }, { closeReason: "" })).toMatchObject({ ok: false });
  });

  it("keeps the stored reason when other fields change", () => {
    expect(leadCloseRule({ status: "Closed", closeReason: "Spam", closeNote: "" }, {})).toMatchObject({ ok: true, fields: { closeReason: "Spam" } });
  });

  it("counts calls, emails, WhatsApp and meetings as a first response", () => {
    expect(isResponseKind("email")).toBe(true);
    expect(isResponseKind("note")).toBe(false);
    expect(isResponseKind("system")).toBe(false);
  });
});

describe("CSV rows", () => {
  const deal = {
    id: 1,
    title: "Acme copilot",
    company: "Acme",
    contactName: "Jane",
    email: "j@acme.in",
    phone: "",
    source: "Referral",
    service: "AI Solutions",
    stage: "Lost",
    valueInr: 168000,
    probability: 0,
    nextAction: "",
    nextActionDate: "",
    lostReason: "Chose in-house",
    clientId: 3,
    leadId: null,
    assignedTo: null,
    notes: "",
    contactId: null,
    referredByClientId: 9,
    currency: "USD",
    lostReasonCode: "Went elsewhere",
    valueForeign: 2000,
    wonAt: "",
    lostAt: "2026-12-01T10:00:00.000Z",
    stageChangedAt: "",
    fxToInr: 84,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "",
  } satisfies Deal;

  it("writes deals with the foreign value, INR value and names", () => {
    const [header, row] = dealCsvRows([deal], new Map([[3, "Acme Ltd"], [9, "Partner Co"]]));
    expect(row[header.indexOf("Account")]).toBe("Acme Ltd");
    expect(row[header.indexOf("Value")]).toBe("2000");
    expect(row[header.indexOf("Value (INR)")]).toBe("168000");
    expect(row[header.indexOf("Referred by")]).toBe("Partner Co");
    expect(row[header.indexOf("Lost reason")]).toBe("Went elsewhere: Chose in-house");
    expect(row[header.indexOf("Lost at")]).toBe("2026-12-01");
  });

  it("writes accounts with health columns", () => {
    const account: AccountRow = {
      id: 3,
      name: "Jane",
      company: "Acme Ltd",
      email: "",
      phone: "",
      gstin: "",
      address: "",
      notes: "",
      ...CLIENT_DEFAULTS,
      portalToken: "x",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "",
      lastTouchAt: "2026-12-01T00:00:00.000Z",
      dormant: false,
      openDeals: 2,
      activeProjects: 1,
      primaryContact: "Jane",
    };
    const [header, row] = accountCsvRows([account]);
    expect(row[header.indexOf("Account")]).toBe("Acme Ltd");
    expect(row[header.indexOf("Open deals")]).toBe("2");
    expect(row[header.indexOf("Dormant")]).toBe("no");
  });
});
