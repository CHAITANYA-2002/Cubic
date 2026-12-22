import { z } from "zod";

// Public site settings: contact details, socials, rate card and FX. Defaults live here so the
// prerendered HTML is complete without a backend; the admin can override every field at runtime.

export const CURRENCIES = ["INR", "USD", "EUR", "AED"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const OFFER_IDS = [
  "diagnostic",
  "landing",
  "website",
  "webapp",
  "ai",
  "uiux",
  "marketing",
  "care",
  "fractional",
] as const;
export type OfferId = (typeof OFFER_IDS)[number];

const amount = z.coerce.number().int().min(0).max(1_000_000_000);

/** Offers sold at one set price. Every other offer publishes a starting price ("From …"). */
const FIXED_PRICE_OFFERS: ReadonlySet<OfferId> = new Set<OfferId>(["diagnostic"]);
export const isFixedPrice = (offer: OfferId) => FIXED_PRICE_OFFERS.has(offer);

// One number per market: the starting price. There is no published maximum, so a larger scope is
// never "above the range". Internal quoting ranges live in firm/playbooks/pricing.md only.
export const offerPriceSchema = z.object({
  inr: amount,
  usd: amount,
  monthly: z.boolean().default(false),
});

const optionalUrl = z.string().trim().url().max(300).or(z.literal(""));

export const testimonialSchema = z.object({
  quote: z.string().trim().min(10).max(600),
  name: z.string().trim().min(2).max(80),
  role: z.string().trim().max(80).default(""),
  company: z.string().trim().max(120).default(""),
});

export const siteSettingsSchema = z.object({
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(30),
  whatsapp: z.string().trim().regex(/^\d{8,15}$/, "Digits only, with country code"),
  hours: z.string().trim().max(120),
  address: z.string().trim().max(240),
  socials: z.object({
    linkedin: optionalUrl,
    instagram: optionalUrl,
    github: optionalUrl,
    x: optionalUrl,
  }),
  // How many units of each currency equal one US dollar. Used only for EUR and AED, which are
  // derived from the USD card; INR has its own card because the Indian market prices differently.
  fx: z.object({ EUR: z.coerce.number().positive().max(10), AED: z.coerce.number().positive().max(10) }),
  prices: z.object(Object.fromEntries(OFFER_IDS.map((id) => [id, offerPriceSchema])) as Record<OfferId, typeof offerPriceSchema>),
  testimonials: z.array(testimonialSchema).max(12),
  acceptingProjects: z.boolean(),
});

export type SiteSettings = z.infer<typeof siteSettingsSchema>;
export type OfferPrice = z.infer<typeof offerPriceSchema>;
export type Testimonial = z.infer<typeof testimonialSchema>;

// Starting prices. INR mirrors firm/playbooks/pricing.md Part 2: what Indian freelancers and small
// studios publish as their own "starting from" price (researched December 2026; sources are listed
// there). USD is the international card, benchmarked the same way. The ai price and the diagnostic
// match AGENT_LAUNCH_PRICES in client/src/data/agent-launch.ts, so change those together.
export const DEFAULT_SITE: SiteSettings = {
  email: "chaitanyakhurana10@gmail.com",
  phone: "+91 79769 89699",
  whatsapp: "917976989699",
  hours: "Mon–Sat, 10:00–19:00 IST",
  address: "India · remote-first, working with teams worldwide",
  socials: { linkedin: "https://www.linkedin.com/in/chaitanya-khurana10/", instagram: "", github: "https://github.com/CHAITANYA-2002", x: "" },
  fx: { EUR: 0.92, AED: 3.67 },
  prices: {
    diagnostic: { inr: 15_000, usd: 1_200, monthly: false },
    landing: { inr: 15_000, usd: 500, monthly: false },
    website: { inr: 25_000, usd: 1_200, monthly: false },
    webapp: { inr: 75_000, usd: 5_000, monthly: false },
    ai: { inr: 30_000, usd: 5_000, monthly: false },
    uiux: { inr: 25_000, usd: 1_500, monthly: false },
    marketing: { inr: 15_000, usd: 500, monthly: true },
    care: { inr: 4_000, usd: 100, monthly: true },
    fractional: { inr: 40_000, usd: 1_200, monthly: true },
  },
  testimonials: [],
  acceptingProjects: true,
};

const niceRound = (value: number) => {
  const step = value >= 10_000 ? 500 : value >= 1_000 ? 100 : 10;
  return Math.round(value / step) * step;
};

/** Price of an offer in the requested currency. EUR and AED are derived from USD. */
export function priceIn(price: OfferPrice, currency: Currency, fx: SiteSettings["fx"]): number {
  if (currency === "INR") return price.inr;
  if (currency === "USD") return price.usd;
  return niceRound(price.usd * fx[currency]);
}
