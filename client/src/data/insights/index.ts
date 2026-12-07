import type { Article, Block } from "./types";
import { websiteCostIndia } from "./website-cost-india";
import { whatsappExcelToSoftware } from "./whatsapp-excel-to-software";
import { aiAgentsSmallBusiness } from "./ai-agents-small-business";
import { hiringDeveloperQuestions } from "./hiring-developer-questions";
import { aiRareEvents } from "./ai-rare-events";
import { privateAiOnALaptop } from "./private-ai-on-a-laptop";

export type { Article, Block, Cover, Section } from "./types";

/** Newest first. */
export const articles: Article[] = [
  websiteCostIndia,
  whatsappExcelToSoftware,
  aiAgentsSmallBusiness,
  hiringDeveloperQuestions,
  aiRareEvents,
  privateAiOnALaptop,
]
  .slice()
  .sort((a, b) => b.published.localeCompare(a.published));

export const INSIGHT_PATHS = ["/insights", ...articles.map((article) => `/insights/${article.slug}`)];

export const findArticle = (slug: string) => articles.find((article) => article.slug === slug);

/** Inline marks removed: "[label](/path)" -> "label", "**bold**" -> "bold". */
export const plainText = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");

const blockText = (block: Block): string[] => {
  if (block.type === "list") return block.items.map(plainText);
  if (block.type === "prices") return [];
  if (block.type === "figure") return block.caption ? [plainText(block.caption)] : [];
  return [plainText(block.text)];
};

/** Article body as plain lines: headings, paragraphs, list items and FAQ answers. */
export function articleLines(article: Article): string[] {
  return [
    ...article.takeaways,
    ...article.sections.flatMap((section) => [section.heading, ...section.blocks.flatMap(blockText)]),
    ...article.faqs.flatMap((faq) => [faq.q, faq.a]),
  ];
}

/** Reading time at 220 words a minute, rounded up, never below 2. */
export function readingMinutes(article: Article): number {
  const words = articleLines(article).join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.ceil(words / 220));
}

/** Other articles, the same service first. */
export const relatedArticles = (article: Article, count = 2) =>
  [...articles.filter((other) => other.slug !== article.slug)]
    .sort((a, b) => Number(b.service === article.service) - Number(a.service === article.service))
    .slice(0, count);
