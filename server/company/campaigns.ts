import { Hono } from "hono";
import { campaignInput, type Campaign, type CampaignWithResults } from "../../shared/company";
import type { D1Database } from "../db/d1";
import type { AppEnv } from "../env";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { campaigns } from "./tables";

/** Marketing campaigns and the leads traced to them. Mounted behind requireUser + "campaigns". */
export const campaignRoutes = new Hono<AppEnv>();

const now = () => new Date().toISOString();

type ResultRow = { code: string; leads: number; deals_won: number; revenue: number };

/**
 * Leads carry "campaign=<code>" in their utm field (see client/src/lib/attribution.ts). A deal
 * counts as won revenue for a campaign when it came from one of those leads.
 */
async function resultsByCode(db: D1Database, codes: string[]): Promise<Map<string, ResultRow>> {
  if (codes.length === 0) return new Map();
  const values = codes.map(() => "(?)").join(", ");
  const sql = `
    WITH codes(code) AS (VALUES ${values})
    SELECT codes.code AS code,
      COUNT(DISTINCT leads.id) AS leads,
      COUNT(DISTINCT CASE WHEN deals.stage = 'Won' THEN deals.id END) AS deals_won,
      COALESCE(SUM(CASE WHEN deals.stage = 'Won' THEN deals.value_inr ELSE 0 END), 0) AS revenue
    FROM codes
    LEFT JOIN leads ON (leads.utm LIKE '%campaign=' || codes.code || ';%' OR leads.utm LIKE '%campaign=' || codes.code)
    LEFT JOIN deals ON deals.lead_id = leads.id
    GROUP BY codes.code`;
  const { results } = await db.prepare(sql).bind(...codes).all<ResultRow>();
  return new Map(results.map((row) => [row.code, row]));
}

campaignRoutes.get("/api/os/campaigns", async (c) => {
  const db = c.env.DB;
  const rows = await campaigns.all(db);
  const results = await resultsByCode(db, Array.from(new Set(rows.map((row) => row.utmCampaign).filter(Boolean))));
  const withResults: CampaignWithResults[] = rows.map((row) => {
    const result = results.get(row.utmCampaign);
    return { ...row, leads: Number(result?.leads ?? 0), dealsWon: Number(result?.deals_won ?? 0), revenueInr: Number(result?.revenue ?? 0) };
  });
  return c.json(withResults);
});

campaignRoutes.post("/api/os/campaigns", async (c) => {
  const db = c.env.DB;
  const input = campaignInput.parse(await readJson(c));
  const stamp = now();
  const row: Omit<Campaign, "id"> = { ...input, createdAt: stamp, updatedAt: stamp };
  const [inserted] = await db.batch([campaigns.insert(db, row), ...logActivity(db, "campaign", `Campaign added: ${input.name} (${input.channel})`)]);
  return c.json(campaigns.firstRow(inserted), 201);
});

campaignRoutes.patch("/api/os/campaigns/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = await campaigns.byId(db, id);
  if (!previous) throw new HttpError(404, "Campaign not found");
  const input = campaignInput.parse({ ...previous, ...(await readJson(c)) });
  const statements = [campaigns.update(db, id, { ...input, updatedAt: now() })];
  if (input.status !== previous.status) statements.push(...logActivity(db, "campaign", `${input.name}: ${previous.status} → ${input.status}`));
  const [updated] = await db.batch(statements);
  return c.json(campaigns.firstRow(updated));
});

campaignRoutes.delete("/api/os/campaigns/:id", async (c) => {
  const result = await campaigns.remove(c.env.DB, parseId(c)).run();
  if (result.meta.changes === 0) throw new HttpError(404, "Campaign not found");
  return c.body(null, 204);
});
