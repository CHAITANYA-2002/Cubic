import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OFFER_IDS } from "../../shared/site";
import { SERVICE_SLUGS } from "../../client/src/data/services";
import { articleLines, articles, findArticle, INSIGHT_PATHS, plainText, readingMinutes, relatedArticles } from "../../client/src/data/insights";
import type { Block } from "../../client/src/data/insights";
import { buildCorpus } from "../chat/knowledge";
import { DEFAULT_SITE } from "../../shared/site";

const ROUTES = new Set([
  "/", "/services", "/work", "/pricing", "/about", "/faq", "/contact", "/book", "/terms", "/privacy", "/cookies",
  ...SERVICE_SLUGS.map((slug) => `/services/${slug}`),
  ...INSIGHT_PATHS,
]);

const texts = (block: Block): string[] => {
  if (block.type === "list") return block.items;
  if (block.type === "prices") return [];
  if (block.type === "figure") return block.caption ? [block.caption] : [];
  return [block.text];
};
const allText = (slug: string) => {
  const article = findArticle(slug)!;
  return [
    ...article.takeaways,
    ...article.sections.flatMap((section) => section.blocks.flatMap(texts)),
    ...article.faqs.flatMap((faq) => [faq.q, faq.a]),
  ];
};

describe("insights articles", () => {
  it("have unique, URL-safe slugs and newest-first order", () => {
    const slugs = articles.map((article) => article.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    slugs.forEach((slug) => expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
    const dates = articles.map((article) => article.published);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("keep search snippets within limits", () => {
    for (const article of articles) {
      expect(article.description.length, article.slug).toBeLessThanOrEqual(170);
      expect(article.title.length, article.slug).toBeLessThanOrEqual(100);
      expect(article.published).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("only link to pages that exist", () => {
    for (const article of articles) {
      const links = allText(article.slug).flatMap((text) => [...text.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]));
      links.filter((href) => href.startsWith("/")).forEach((href) => expect(ROUTES.has(href), `${article.slug} -> ${href}`).toBe(true));
    }
  });

  it("reference real services and price lines", () => {
    for (const article of articles) {
      expect(SERVICE_SLUGS).toContain(article.service);
      article.sections.flatMap((section) => section.blocks).forEach((block) => {
        if (block.type === "prices") block.offers.forEach((offer) => expect(OFFER_IDS).toContain(offer));
      });
    }
  });

  it("never hard-code a rupee or dollar figure (prices come from the live list)", () => {
    for (const article of articles) {
      allText(article.slug).forEach((text) => expect(text, article.slug).not.toMatch(/[₹$]\s?\d/));
    }
  });

  it("have a cover and figures served from /public, each with alt text", () => {
    for (const article of articles) {
      const figures = article.sections.flatMap((section) => section.blocks).filter((block) => block.type === "figure");
      [article.cover, ...figures].forEach((image) => {
        expect(image.src, article.slug).toMatch(/^\/images\/.+\.(webp|svg|png|jpg)$/);
        expect(existsSync(join("client/public", image.src)), `${article.slug} -> ${image.src}`).toBe(true);
        expect(image.alt.length, article.slug).toBeGreaterThan(10);
      });
    }
  });

  it("strips inline marks for plain text and reading time", () => {
    expect(plainText("See [our work](/work) and **this**.")).toBe("See our work and this.");
    articles.forEach((article) => {
      expect(articleLines(article).join(" ")).not.toMatch(/\]\(|\*\*/);
      expect(readingMinutes(article)).toBeGreaterThanOrEqual(2);
    });
  });

  it("suggests other articles, never the same one", () => {
    const first = articles[0];
    const related = relatedArticles(first);
    expect(related).toHaveLength(2);
    expect(related.map((article) => article.slug)).not.toContain(first.slug);
  });

  it("are part of the website assistant's knowledge, with their links", () => {
    const corpus = buildCorpus(DEFAULT_SITE, []);
    for (const article of articles) {
      expect(corpus.some((chunk) => chunk.id.startsWith(`insight-${article.slug}`) && chunk.title.includes(`/insights/${article.slug}`))).toBe(true);
    }
  });
});
