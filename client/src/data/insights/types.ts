import type { OfferId } from "@shared/site";
import type { ServiceSlug } from "../services";

// Insights articles are written in English (like the legal pages) and rendered in every locale
// with a note. Inline text supports two marks only: [label](/path) links and **bold**.

export type Block =
  | { type: "p"; text: string }
  | { type: "h3"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  /** Live price ranges from the site settings, so articles never disagree with /pricing. */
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
  /** Header image, also shown on the index card and used as the share image. */
  cover: Cover;
  takeaways: string[];
  sections: Section[];
  faqs: Array<{ q: string; a: string }>;
};
