import { describe, expect, it } from "vitest";
import { AGENT_LAUNCH_PRICES as prices, SEPARATE_TOTAL, agentLaunch } from "../../client/src/data/agent-launch";
import { DEFAULT_SITE } from "../../shared/site";

describe("Agent Launch prices", () => {
  it("make sense against each other", () => {
    expect(prices.core).toBeLessThan(prices.plus);
    expect(prices.plus).toBeLessThan(prices.suite);
    // The page says the Suite costs less than launching the three one by one.
    expect(prices.suite).toBeLessThan(SEPARATE_TOTAL);
  });
  it("match the USD rate card", () => {
    expect(prices.core).toBe(DEFAULT_SITE.prices.ai.usd);
    expect(prices.diagnostic).toBe(DEFAULT_SITE.prices.diagnostic.usd);
  });
  it("keep the meta description within search-result length", () => {
    expect(agentLaunch.metaDescription.length).toBeLessThanOrEqual(200);
  });
});
