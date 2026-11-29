import { describe, expect, it } from "vitest";
import { campaignInput, campaignLink, candidateInput, DEFAULT_ONBOARDING, isOnPayroll, openingInput, personInput } from "./company";
import { can } from "./team";

describe("company access", () => {
  it("lets owners and admins run hiring, people and campaigns", () => {
    for (const area of ["hiring", "people", "campaigns"] as const) {
      expect(can("owner", area)).toBe(true);
      expect(can("admin", area)).toBe(true);
    }
  });

  it("keeps salaries and hiring away from sales and delivery", () => {
    expect(can("sales", "people")).toBe(false);
    expect(can("sales", "hiring")).toBe(false);
    expect(can("delivery", "people")).toBe(false);
    expect(can("delivery", "campaigns")).toBe(false);
  });

  it("lets sales run campaigns", () => {
    expect(can("sales", "campaigns")).toBe(true);
  });
});

describe("hiring input", () => {
  it("needs a role title and fills sensible defaults", () => {
    expect(() => openingInput.parse({ title: "" })).toThrow();
    const opening = openingInput.parse({ title: "Full-stack developer" });
    expect(opening).toMatchObject({ status: "Open", type: "Full-time", mode: "Remote", headcount: 1 });
  });

  it("rejects links that are not http(s) and ratings outside 0–5", () => {
    expect(() => candidateInput.parse({ name: "Asha", resumeUrl: "javascript:alert(1)" })).toThrow();
    expect(() => candidateInput.parse({ name: "Asha", rating: 6 })).toThrow();
    expect(candidateInput.parse({ name: "Asha", resumeUrl: "https://drive.google.com/x" }).stage).toBe("Applied");
  });
});

describe("people", () => {
  it("starts new people with the onboarding checklist", () => {
    const person = personInput.parse({ name: "Ravi" });
    expect(person.status).toBe("Onboarding");
    expect(person.onboarding).toHaveLength(DEFAULT_ONBOARDING.length);
    expect(person.onboarding.every((item) => !item.done)).toBe(true);
  });

  it("counts everyone except exited people on payroll", () => {
    expect(isOnPayroll({ status: "Active" })).toBe(true);
    expect(isOnPayroll({ status: "On notice" })).toBe(true);
    expect(isOnPayroll({ status: "Exited" })).toBe(false);
  });
});

describe("campaigns", () => {
  it("only accepts url-safe tracking codes", () => {
    expect(campaignInput.parse({ name: "Clinic push", utmCampaign: "Clinic-Dec_2026" }).utmCampaign).toBe("clinic-dec_2026");
    expect(() => campaignInput.parse({ name: "Clinic push", utmCampaign: "clinic dec" })).toThrow();
  });

  it("builds tracked links that the site's attribution can read back", () => {
    const link = campaignLink("https://chaitanyakhurana.com/", { utmCampaign: "clinic-dec", channel: "Google Ads" });
    expect(link).toBe("https://chaitanyakhurana.com/?utm_source=google-ads&utm_medium=campaign&utm_campaign=clinic-dec");
    expect(campaignLink("https://x.dev/?a=1", { utmCampaign: "c1", channel: "Email" })).toContain("?a=1&utm_source=email");
    expect(campaignLink("https://x.dev/", { utmCampaign: "", channel: "Email" })).toBe("https://x.dev/");
  });
});
