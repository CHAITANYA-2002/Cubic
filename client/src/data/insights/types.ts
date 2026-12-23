import type { OfferId } from "@shared/site";
import type { ArtName } from "@/components/art/IsoArt";
import type { ServiceSlug } from "../services";

// Insights articles are written in English (like the legal pages) and rendered in every locale
// with a note. Inline text supports two marks only: [label](/path) links and **bold**.

export type Block =
  | { type: "p"; text: string }
  | { type: "h3"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  /** Live starting prices from the site settings, so articles never disagree with /pricing. */
  | { type: "prices"; offers: OfferId[] }
  | { type: "note"; text: string }
  /** An image from /public with alt text for screen readers and an optional visible caption. */
  | { type: "figure"; src: string; alt: string; caption?: string }
  /** A pull quote: one short line worth remembering. */
  | { type: "quote"; text: string };

export type Cover = { src: string; alt: string };

export type Section = { heading: string; blocks: Block[] };

export type Article = {
  slug: string;
  title: string;
  /** Meta description: under ~160 characters. */
  description: string;
  /** One or two sentences for the index card. */
  excerpt: string;
  topic: string;
  /** ISO dates (YYYY-MM-DD). */
  published: string;
  updated?: string;
  service: ServiceSlug;
  /** Header image, also shown in the list and used as the share image. */
  cover: Cover;
  /** A line drawing shown on the site in place of the cover image. */
  art?: ArtName;
  takeaways: string[];
  sections: Section[];
  faqs: Array<{ q: string; a: string }>;
};

/** The date an article last changed: its update date, or the publish date if it has never been revised. */
export const lastModified = (article: Pick<Article, "published" | "updated">): string => article.updated ?? article.published;

/** The RSS feed of the English articles, written at build time by script/seo-files.ts. */
export const INSIGHTS_FEED_PATH = "/insights/rss.xml";
