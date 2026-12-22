import { describe, expect, it } from "vitest";
import { LEAD_SOURCES } from "./crm";
import { applyMapping, guessMapping, looseDate, looseNumber, mapDealStage, normaliseDealRow, normaliseLeadRow, normaliseTargetRow, parseCsv } from "./csv";
import { DEAL_STAGES, dealInput } from "./os";
import { targetInput } from "./outreach";

const TARGETS_HEADER = "id,company,website,industry,size,city,buyer_name,buyer_role,linkedin,email,observed_trigger,wedge_service,warmth,researched_on,status";
const PIPELINE_HEADER = "id,company,contact_name,role,email,phone,source,service,stage,value_inr,probability,next_action,next_action_date,last_touch,owner,notes";

describe("parseCsv", () => {
  it("keeps commas inside quotes and unescapes doubled quotes", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\n')).toEqual([["a", "b, c", 'say "hi"']]);
  });

  it("handles CRLF, a BOM and an empty trailing line", () => {
    expect(parseCsv("\uFEFFname,email\r\nAsha,a@x.test\r\n\r\n")).toEqual([
      ["name", "email"],
      ["Asha", "a@x.test"],
    ]);
  });

  it("keeps line breaks inside quoted fields and empty cells", () => {
    expect(parseCsv('x,"line 1\r\nline 2",\ny,,z')).toEqual([
      ["x", "line 1\r\nline 2", ""],
      ["y", "", "z"],
    ]);
  });

  it("drops blank lines in the middle and a last line without a newline", () => {
    expect(parseCsv("a,b\n\n,\nc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });
});

describe("guessMapping", () => {
  it("maps every useful column of firm/targets.csv", () => {
    const mapping = guessMapping(TARGETS_HEADER.split(","), "targets");
    expect(mapping).toEqual([
      "", "company", "website", "industry", "size", "city", "buyerName", "buyerRole", "linkedin", "email", "observedTrigger", "wedgeService", "warmth", "researchedOn", "status",
    ]);
  });

  it("maps firm/pipeline.csv and ignores id, last_touch and owner", () => {
    const mapping = guessMapping(PIPELINE_HEADER.split(","), "deals");
    expect(mapping).toEqual([
      "", "company", "contactName", "role", "email", "phone", "source", "service", "stage", "valueInr", "probability", "nextAction", "nextActionDate", "", "", "notes",
    ]);
  });

  it("never maps two columns to the same field", () => {
    expect(guessMapping(["Email", "E-mail address", "Phone"], "leads")).toEqual(["email", "", "phone"]);
  });

  it("builds row objects from the mapping and trims values", () => {
    expect(applyMapping([["1", " Acme ", "x"]], ["", "company", ""])).toEqual([{ company: "Acme" }]);
  });
});

describe("row normalisers", () => {
  it("reads loose numbers and dates", () => {
    expect(looseNumber("₹1,20,000")).toBe("120000");
    expect(looseNumber("7/10")).toBe("7");
    expect(looseNumber("n/a")).toBe("");
    expect(looseDate("22/12/2026")).toBe("2026-12-22");
    expect(looseDate("2026-12-22T10:00:00Z")).toBe("2026-12-22");
    expect(looseDate("12/31/2026")).toBe("");
  });

  it("turns a targets.csv row into a valid target", () => {
    const [row] = applyMapping([["7", "Acme", "acme.in", "Retail", "11-50", "Jaipur", "Asha Rao", "COO", "", "ASHA@ACME.IN", "Slow checkout", "Website", "8", "2026-12-20", "contacted"]], guessMapping(TARGETS_HEADER.split(","), "targets"));
    const target = targetInput.parse(normaliseTargetRow(row));
    expect(target).toMatchObject({ company: "Acme", email: "asha@acme.in", warmth: 8, outreachStatus: "Contacted", city: "Jaipur", country: "IN" });
  });

  it("maps pipeline stages and refuses Won", () => {
    expect(mapDealStage("Contacted", DEAL_STAGES)).toBe("Lead");
    expect(mapDealStage("replied", DEAL_STAGES)).toBe("Qualified");
    expect(mapDealStage("proposal", DEAL_STAGES)).toBe("Proposal");
    expect(mapDealStage("Won", DEAL_STAGES)).toBe("won");
  });

  it("turns a pipeline.csv row into a valid deal", () => {
    const [row] = applyMapping(
      [["1", "Acme", "Asha", "COO", "a@acme.in", "", "Referral", "AI agent", "Discovery", "₹2,50,000", "30%", "Send scope", "2026-12-30", "", "", "Met at event"]],
      guessMapping(PIPELINE_HEADER.split(","), "deals"),
    );
    const deal = dealInput.parse(normaliseDealRow(row, DEAL_STAGES));
    expect(deal).toMatchObject({ title: "Acme — AI agent", stage: "Discovery", valueInr: 250000, probability: 30, nextActionDate: "2026-12-30", notes: "Role: COO\nMet at event" });
  });

  it("maps a lead source case-insensitively, else Other", () => {
    expect(normaliseLeadRow({ name: "Asha", source: "linkedin" }, LEAD_SOURCES).source).toBe("LinkedIn");
    expect(normaliseLeadRow({ name: "Asha", source: "billboard" }, LEAD_SOURCES).source).toBe("Other");
  });
});
