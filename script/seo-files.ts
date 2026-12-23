import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_SITE, OFFER_IDS, isFixedPrice } from "../shared/site";
import { en } from "../client/src/i18n/en";
import { EMBED_HOSTS, projects } from "../client/src/data/work";
import { articles, INSIGHT_PATHS } from "../client/src/data/insights";
import { AGENT_LAUNCH_PATH, AGENT_LAUNCH_PRICES } from "../client/src/data/agent-launch";
import { INSIGHTS_FEED_PATH, lastModified } from "../client/src/data/insights/types";

// Published in English only: one sitemap entry, no hreflang set (locale copies canonicalise to English).
const ENGLISH_ONLY = new Set(["/terms", "/privacy", "/cookies", ...INSIGHT_PATHS, AGENT_LAUNCH_PATH]);
// Pages that show the live-work screenshots, for Google Images.
const WITH_SCREENSHOTS = new Set(["/", "/work"]);

const url = (siteUrl: string, pagePath: string, locale: string) => {
  const prefix = locale === "en" ? "" : `/${locale}`;
  return `${siteUrl}${pagePath === "/" ? prefix || "/" : `${prefix}${pagePath}`}`;
};

/** ISO date of the newest article change, or undefined when there are no articles. */
const newestArticleDate = (): string | undefined =>
  articles.map(lastModified).reduce<string | undefined>((newest, date) => (!newest || date > newest ? date : newest), undefined);

/**
 * Real last-change dates, where the content carries one: each article's own date, and the newest
 * article for the index. Other pages have no tracked date, so their entries omit <lastmod> rather
 * than claim a change on every build.
 */
function lastmodDates(): ReadonlyMap<string, string> {
  const newest = newestArticleDate();
  return new Map<string, string>([
    ...articles.map((article) => [`/insights/${article.slug}`, lastModified(article)] as [string, string]),
    ...(newest ? [["/insights", newest] as [string, string]] : []),
  ]);
}

function sitemap(siteUrl: string, locales: readonly string[], paths: string[]): string {
  const lastmods = lastmodDates();
  const screenshots = projects
    .map((project) => `    <image:image><image:loc>${siteUrl}${project.image}</image:loc></image:image>`)
    .join("\n");
  const entries = paths.flatMap((pagePath) => {
    const pageLocales = ENGLISH_ONLY.has(pagePath) ? ["en"] : locales;
    return pageLocales.map((locale) => {
      const alternates = ENGLISH_ONLY.has(pagePath)
        ? []
        : [...locales.map((alt) => `    <xhtml:link rel="alternate" hreflang="${alt}" href="${url(siteUrl, pagePath, alt)}"/>`),
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(siteUrl, pagePath, "en")}"/>`];
      const lastmod = lastmods.get(pagePath);
      const lines = [
        `    <loc>${url(siteUrl, pagePath, locale)}</loc>`,
        ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
        ...alternates,
        ...(WITH_SCREENSHOTS.has(pagePath) ? [screenshots] : []),
      ];
      return `  <url>\n${lines.join("\n")}\n  </url>`;
    });
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join("\n")}\n</urlset>\n`;
}

// AI crawlers are named to say they are welcome. They share one group with "*": a crawler obeys only
// the most specific group that names it, so a separate "Allow: /" group would drop the Disallow rules.
const CRAWLERS = [
  "*",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
];

/** Private areas: the workspace, the API, and each visitor's booking-management link in every language. */
const privatePaths = (locales: readonly string[]) => [
  "/admin",
  "/portal",
  "/api/",
  ...locales.map((locale) => `${locale === "en" ? "" : `/${locale}`}/book/manage`),
];

const robots = (siteUrl: string, locales: readonly string[]) => [
  "# Search engines and AI assistants are welcome to read the public site.",
  ...CRAWLERS.map((agent) => `User-agent: ${agent}`),
  "Allow: /",
  ...privatePaths(locales).map((pagePath) => `Disallow: ${pagePath}`),
  "",
  `Sitemap: ${siteUrl}/sitemap.xml`,
  "",
].join("\n");

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** "2026-12-03" -> "Thu, 03 Dec 2026 00:00:00 GMT" (RFC 822, as RSS 2.0 requires). */
const rssDate = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`).toUTCString();

function rssItem(siteUrl: string, article: (typeof articles)[number]): string {
  const link = `${siteUrl}/insights/${article.slug}`;
  return [
    "    <item>",
    `      <title>${escapeXml(article.title)}</title>`,
    `      <link>${link}</link>`,
    `      <guid isPermaLink="true">${link}</guid>`,
    `      <description>${escapeXml(article.description)}</description>`,
    `      <category>${escapeXml(article.topic)}</category>`,
    `      <dc:creator>${escapeXml(en.about.founderName)}</dc:creator>`,
    `      <pubDate>${rssDate(article.published)}</pubDate>`,
    "    </item>",
  ].join("\n");
}

/** RSS 2.0 feed of the Insights articles (English only, like the articles), newest first. */
function rss(siteUrl: string): string {
  const newest = newestArticleDate();
  const channel = [
    "    <title>CubicTech Insights</title>",
    `    <link>${siteUrl}/insights</link>`,
    `    <description>${escapeXml(en.insights.metaDescription)}</description>`,
    "    <language>en</language>",
    ...(newest ? [`    <lastBuildDate>${rssDate(newest)}</lastBuildDate>`] : []),
    `    <atom:link href="${siteUrl}${INSIGHTS_FEED_PATH}" rel="self" type="application/rss+xml"/>`,
    ...articles.map((article) => rssItem(siteUrl, article)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">\n  <channel>\n${channel.join("\n")}\n  </channel>\n</rss>\n`;
}

const money = (value: number, currency: "INR" | "USD") =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

/** A plain-text brief for AI assistants (https://llmstxt.org). Generated from the same content as the site. */
function llms(siteUrl: string): string {
  const offers = OFFER_IDS.map((id) => {
    const price = DEFAULT_SITE.prices[id];
    const from = isFixedPrice(id) ? "" : "from ";
    return `- ${en.common.offerNames[id]}: ${from}${money(price.inr, "INR")} (India) / ${from}${money(price.usd, "USD")} (international)${price.monthly ? " per month" : ""}`;
  });
  const services = Object.entries(en.services.items).map(([slug, item]) =>
    `- [${en.common.serviceNames[slug as keyof typeof en.common.serviceNames]}](${siteUrl}/services/${slug}): ${item.short} Typical timeline: ${item.timeline}.`);
  const faqs = en.faq.categories.flatMap((category) => category.items).map((item) => `### ${item.q}\n${item.a}`);

  return `# CubicTech

> ${en.common.footer.blurb}

- Website: ${siteUrl}
- Contact: ${DEFAULT_SITE.email} · WhatsApp ${DEFAULT_SITE.phone} · ${DEFAULT_SITE.hours}
- Founder: Chaitanya Khurana (founder & principal engineer)
- Languages on the site: English, Hindi, Arabic, German, French
- Engagement model: fixed price in writing, milestone payments 40/30/30, client owns the code on full payment, 30-day defect warranty

## Services
${services.join("\n")}

## Pricing (starting prices; larger scope costs more, and each proposal names one fixed price)
${offers.join("\n")}
EUR and AED prices are derived from the USD card. Details: ${siteUrl}/pricing

## Agent Launch (fixed-price AI systems for US and UK teams)
- ${siteUrl}${AGENT_LAUNCH_PATH} — one AI system or three connected ones (front desk, operations, revenue dashboard), built on the client's own tools and accounts, a person approves anything that sends, pays or promises. Core from USD ${AGENT_LAUNCH_PRICES.core.toLocaleString("en-US")} (4 weeks), Plus from USD ${AGENT_LAUNCH_PRICES.plus.toLocaleString("en-US")} (6 weeks), Suite of all three from USD ${AGENT_LAUNCH_PRICES.suite.toLocaleString("en-US")} (12 weeks), 40/30/30, client owns the code, 30-day defect warranty. Optional one-week Diagnostic USD ${AGENT_LAUNCH_PRICES.diagnostic.toLocaleString("en-US")}, credited within 30 days.

## Insights (guides written by the founder)
${articles.map((article) => `- [${article.title}](${siteUrl}/insights/${article.slug}): ${article.description}`).join("\n")}

## Live work
- ${siteUrl}/work — live builds with links; product demos are labelled as demos and run on sample data.
- ${siteUrl}/built — ${en.built.metaDescription}

## Frequently asked questions
${faqs.join("\n\n")}
`;
}

// The last three keep old brand image links alive: social previews and browsers may still hold them.
const redirects = `/admin/* /admin 200
/portal/* /admin 200
/og.png /share-card.png 301
/favicon.png /icon-192.png 301
/logo-mark.svg /favicon.svg 301
`;

const headers = `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-5Dl41e/3GkkoYIJh2eaLs6Ijxn91wHKOBIEL84QQTfw=' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://api.web3forms.com https://cloudflareinsights.com; frame-src ${EMBED_HOSTS.join(" ")}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/images/*
  Cache-Control: public, max-age=604800

/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/admin
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store

/admin/*
  X-Robots-Tag: noindex, nofollow

/portal/*
  X-Robots-Tag: noindex, nofollow

https://cubictech.pages.dev/*
  X-Robots-Tag: noindex
`;

export async function writeSeoFiles(outDir: string, siteUrl: string, locales: readonly string[], paths: string[]) {
  const write = async (name: string, content: string) => {
    const target = path.join(outDir, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf8");
  };
  await Promise.all([
    write("sitemap.xml", sitemap(siteUrl, locales, paths)),
    write("robots.txt", robots(siteUrl, locales)),
    write(INSIGHTS_FEED_PATH.slice(1), rss(siteUrl)),
    write("llms.txt", llms(siteUrl)),
    write("_redirects", redirects),
    write("_headers", headers),
  ]);
}
