import { DEFAULT_SITE, OFFER_IDS, isFixedPrice, priceIn, type OfferId, type SiteSettings } from "@shared/site";
import type { Dict } from "@/i18n";
import { LOCALES, LOCALE_META, localizedPath, type Locale } from "@/i18n/config";
import { SERVICE_SLUGS, SERVICE_OFFER, type ServiceSlug } from "@/data/services";
import { projects } from "@/data/work";
import { articleLines, articles, findArticle, INSIGHT_PATHS, type Article } from "@/data/insights";
import { AGENT_LAUNCH_PATH, AGENT_LAUNCH_PRICES, agentLaunch } from "@/data/agent-launch";
import { lastModified } from "@/data/insights/types";

export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "") || "https://cubictech.chaitanyakhurana.com";
export const OG_IMAGE = `${SITE_URL}/share-card.png`;

export type JsonLd = Record<string, unknown>;
export type PageMetaData = {
  title: string;
  description: string;
  path: string;
  locale: Locale;
  noindex?: boolean;
  /** False for pages that exist only in English (legal): canonical points at the English URL and no hreflang set is emitted. */
  localized: boolean;
  /** Open Graph type; articles also carry their publish date. */
  ogType?: "website" | "article";
  published?: string;
  jsonLd: JsonLd[];
};

const LEGAL: Record<string, { title: string; description: string }> = {
  "/terms": { title: "Terms of Service | CubicTech", description: "The terms that govern use of the CubicTech website and the services we provide. Read them before you engage us for a project." },
  "/privacy": { title: "Privacy Policy | CubicTech", description: "How CubicTech collects, uses and protects personal data, and your rights." },
  "/cookies": { title: "Cookie Policy | CubicTech", description: "The essential cookies and browser storage the CubicTech website uses, why it needs them, and how you can control or clear them." },
};

/** Other ways people write the name. Trading name: firm/COMPANY.md. */
export const BRAND_ALIASES = ["Cubic Tech", "Cubic Technologies"];

/** The founder's personal site, as linked from the About page. */
const FOUNDER_SITE = "https://chaitanyakhurana.com";
export const FOUNDER_ID = `${SITE_URL}/about#founder`;

export const absoluteUrl = (path: string, locale: Locale) => `${SITE_URL}${localizedPath(path, locale)}`;

/** Legal pages, Insights and the US/UK Agent Launch page are published in English only; their locale copies carry a note and defer to the English URL. */
export const isLocalized = (path: string) => !LEGAL[path] && path !== "/insights" && !path.startsWith("/insights/") && path !== AGENT_LAUNCH_PATH;

export const canonicalUrl = (meta: Pick<PageMetaData, "path" | "locale" | "localized">) =>
  absoluteUrl(meta.path, meta.localized ? meta.locale : "en");

export const alternates = (path: string) => [
  ...LOCALES.map((locale) => ({ hreflang: locale, href: absoluteUrl(path, locale) })),
  { hreflang: "x-default", href: absoluteUrl(path, "en") },
];

/** The founder, from the About page copy and the site's personal profiles. */
function founder(site: SiteSettings, t: Dict): JsonLd {
  const profiles = [FOUNDER_SITE, site.socials.linkedin.includes("/in/") ? site.socials.linkedin : "", site.socials.github];
  return {
    "@type": "Person",
    "@id": FOUNDER_ID,
    name: t.about.founderName,
    jobTitle: t.about.founderRole,
    url: absoluteUrl("/about", "en"),
    worksFor: { "@id": `${SITE_URL}/#organization` },
    sameAs: profiles.filter(Boolean),
  };
}

function organization(site: SiteSettings, t: Dict): JsonLd {
  const sameAs = Object.values(site.socials).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "@id": `${SITE_URL}/#organization`,
    name: "CubicTech",
    alternateName: BRAND_ALIASES,
    url: SITE_URL,
    logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 },
    image: OG_IMAGE,
    description: t.common.footer.blurb,
    email: site.email,
    telephone: site.phone,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "sales",
      email: site.email,
      telephone: site.phone,
      availableLanguage: ["English", "Hindi"],
    },
    founder: founder(site, t),
    address: { "@type": "PostalAddress", addressCountry: "IN" },
    areaServed: ["IN", "US", "GB", "DE", "FR", "AE", "SA", "EU"],
    knowsAbout: ["Web development", "Web applications", "AI agents", "Workflow automation", "UI/UX design", "SEO", "Digital marketing"],
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "10:00",
      closes: "19:00",
    },
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/**
 * One site, described the same way on every page and in every language: the shared @id must not carry a
 * different url per locale. Search engines take the site name from here, with the host as a fallback.
 */
const website = (): JsonLd => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: `${SITE_URL}/`,
  name: "CubicTech",
  alternateName: [BRAND_ALIASES[0], new URL(SITE_URL).host],
  inLanguage: [...LOCALES],
  publisher: { "@id": `${SITE_URL}/#organization` },
});

const PAGE_TYPE: Record<string, string> = {
  "/about": "AboutPage",
  "/contact": "ContactPage",
  "/work": "CollectionPage",
  "/services": "CollectionPage",
  "/insights": "CollectionPage",
};

const webPage = (path: string, locale: Locale, title: string, description: string): JsonLd => {
  const url = absoluteUrl(path, locale);
  return {
    "@context": "https://schema.org",
    "@type": PAGE_TYPE[path] ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: title,
    description,
    inLanguage: locale,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
    primaryImageOfPage: { "@type": "ImageObject", url: OG_IMAGE, width: 1200, height: 630 },
  };
};

/** The live builds on /work, as an ordered list of creative works. */
const workList = (t: Dict, locale: Locale): JsonLd => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: t.work.metaTitle,
  itemListElement: projects.map((project, index) => ({
    "@type": "ListItem",
    position: index + 1,
    item: {
      "@type": "CreativeWork",
      name: project.name,
      url: project.liveUrl,
      image: `${SITE_URL}${project.image}`,
      description: t.work.projects[project.slug].summary,
      inLanguage: locale,
      creator: { "@id": `${SITE_URL}/#organization` },
    },
  })),
});

const breadcrumb = (items: Array<{ name: string; path: string }>, locale: Locale): JsonLd => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: absoluteUrl(item.path, locale) })),
});

const faqPage = (items: Array<{ q: string; a: string }>): JsonLd => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
});

/** Published price per currency: `price` when fixed, `minPrice` for a starting price; retainers are priced per month (UN/CEFACT unit code MON). */
function offerSpec(offer: OfferId, site: SiteSettings) {
  const price = site.prices[offer];
  const unit = price.monthly ? { "@type": "UnitPriceSpecification", unitCode: "MON" } : { "@type": "PriceSpecification" };
  return (["INR", "USD", "EUR", "AED"] as const).map((currency) => {
    const amount = priceIn(price, currency, site.fx);
    return { ...unit, priceCurrency: currency, ...(isFixedPrice(offer) ? { price: amount } : { minPrice: amount }) };
  });
}

/** The rate card on /pricing: every published offer with its price. */
const offerCatalog = (t: Dict, locale: Locale, site: SiteSettings): JsonLd => ({
  "@context": "https://schema.org",
  "@type": "OfferCatalog",
  "@id": `${absoluteUrl("/pricing", locale)}#offers`,
  name: `${t.common.brand} — ${t.common.nav.pricing}`,
  url: absoluteUrl("/pricing", locale),
  itemListElement: OFFER_IDS.map((id) => ({
    "@type": "Offer",
    name: t.common.offerNames[id],
    itemOffered: { "@type": "Service", name: t.common.offerNames[id], provider: { "@id": `${SITE_URL}/#organization` } },
    offeredBy: { "@id": `${SITE_URL}/#organization` },
    priceSpecification: offerSpec(id, site),
  })),
});

function serviceLd(slug: ServiceSlug, t: Dict, locale: Locale, site: SiteSettings): JsonLd {
  const item = t.services.items[slug];
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: t.common.serviceNames[slug],
    description: item.intro,
    provider: { "@id": `${SITE_URL}/#organization` },
    areaServed: ["IN", "US", "EU", "AE", "SA"],
    url: absoluteUrl(`/services/${slug}`, locale),
    offers: { "@type": "Offer", priceSpecification: offerSpec(SERVICE_OFFER[slug], site) },
  };
}

const blogPosting = (article: Article, t: Dict): JsonLd => {
  const url = absoluteUrl(`/insights/${article.slug}`, "en");
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: article.title,
    description: article.description,
    url,
    mainEntityOfPage: { "@id": `${url}#webpage` },
    datePublished: article.published,
    dateModified: lastModified(article),
    inLanguage: "en",
    articleSection: article.topic,
    wordCount: articleLines(article).join(" ").split(/\s+/).filter(Boolean).length,
    image: `${SITE_URL}${article.cover.src}`,
    author: { "@type": "Person", "@id": FOUNDER_ID, name: t.about.founderName, url: absoluteUrl("/about", "en") },
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
};

/** The Insights index: every article, newest first. */
const blog = (): JsonLd => ({
  "@context": "https://schema.org",
  "@type": "Blog",
  "@id": `${SITE_URL}/insights#blog`,
  name: "CubicTech Insights",
  url: absoluteUrl("/insights", "en"),
  inLanguage: "en",
  publisher: { "@id": `${SITE_URL}/#organization` },
  blogPost: articles.map((article) => ({
    "@type": "BlogPosting",
    headline: article.title,
    url: absoluteUrl(`/insights/${article.slug}`, "en"),
    datePublished: article.published,
  })),
});

/** Title, description and structured data for a page. Shared by the prerenderer and the client. */
export function metaFor(path: string, locale: Locale, t: Dict, site: SiteSettings = DEFAULT_SITE): PageMetaData {
  const base = { path, locale, localized: isLocalized(path), jsonLd: [organization(site, t), website()] };
  const home = { name: t.common.brand, path: "/" };
  const page = (title: string, description: string, extra: JsonLd[] = [], crumbs: Array<{ name: string; path: string }> = []) => ({
    ...base,
    title,
    description,
    jsonLd: [
      ...base.jsonLd,
      webPage(path, locale, title, description),
      ...(crumbs.length ? [breadcrumb([home, ...crumbs], locale)] : []),
      ...extra,
    ],
  });

  if (path === "/") return page(t.home.metaTitle, t.home.metaDescription);
  if (path === "/services") return page(t.services.index.metaTitle, t.services.index.metaDescription, [], [{ name: t.common.nav.services, path }]);
  const serviceSlug = path.startsWith("/services/") ? path.slice("/services/".length) : "";
  if ((SERVICE_SLUGS as readonly string[]).includes(serviceSlug)) {
    const slug = serviceSlug as ServiceSlug;
    const item = t.services.items[slug];
    return page(item.metaTitle, item.metaDescription, [serviceLd(slug, t, locale, site), faqPage(item.faqs)], [
      { name: t.common.nav.services, path: "/services" },
      { name: t.common.serviceNames[slug], path },
    ]);
  }
  if (path === "/work") return page(t.work.metaTitle, t.work.metaDescription, [workList(t, locale)], [{ name: t.common.nav.work, path }]);
  if (path === "/built") return page(t.built.metaTitle, t.built.metaDescription, [], [{ name: t.common.nav.built, path }]);
  if (path === "/pricing") return page(t.pricing.metaTitle, t.pricing.metaDescription, [offerCatalog(t, locale, site)], [{ name: t.common.nav.pricing, path }]);
  if (path === "/about") return page(t.about.metaTitle, t.about.metaDescription, [], [{ name: t.common.nav.about, path }]);
  if (path === "/contact") return page(t.contact.metaTitle, t.contact.metaDescription, [], [{ name: t.common.nav.contact, path }]);
  if (path === "/book") return page(t.booking.metaTitle, t.booking.metaDescription, [], [{ name: t.booking.title, path }]);
  if (path === "/faq") {
    const all = t.faq.categories.flatMap((category) => category.items);
    return page(t.faq.metaTitle, t.faq.metaDescription, [faqPage(all)], [{ name: t.common.nav.faq, path }]);
  }
  if (path === AGENT_LAUNCH_PATH) {
    const offer = (name: string, price: number) => ({ "@type": "Offer", name, priceSpecification: { "@type": "PriceSpecification", priceCurrency: "USD", minPrice: price }, availability: "https://schema.org/InStock" });
    const service: JsonLd = {
      "@context": "https://schema.org",
      "@type": "Service",
      name: "Agent Launch",
      serviceType: "AI agent development",
      description: agentLaunch.metaDescription,
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: ["US", "GB"],
      url: absoluteUrl(AGENT_LAUNCH_PATH, "en"),
      offers: [offer("Agent Launch Core", AGENT_LAUNCH_PRICES.core), offer("Agent Launch Plus", AGENT_LAUNCH_PRICES.plus), offer("Agent Launch Suite", AGENT_LAUNCH_PRICES.suite)],
    };
    return page(agentLaunch.metaTitle, agentLaunch.metaDescription, [service, faqPage(agentLaunch.faq)], [{ name: "Agent Launch", path }]);
  }
  if (path === "/insights") return page(t.insights.metaTitle, t.insights.metaDescription, [blog()], [{ name: t.common.nav.insights, path }]);
  const article = path.startsWith("/insights/") ? findArticle(path.slice("/insights/".length)) : undefined;
  if (article) {
    return {
      ...page(`${article.title} | CubicTech`, article.description, [blogPosting(article, t), ...(article.faqs.length ? [faqPage(article.faqs)] : [])], [
        { name: t.common.nav.insights, path: "/insights" },
        { name: article.title, path },
      ]),
      ogType: "article" as const,
      published: article.published,
    };
  }
  if (LEGAL[path]) return page(LEGAL[path].title, LEGAL[path].description);
  // Noindex: no WebPage node, so the unknown path (or a private booking token) is never published as a URL.
  return { ...base, title: `${t.common.notFound.title} | CubicTech`, description: t.common.notFound.text, noindex: true };
}

export const PUBLIC_PATHS = [
  "/",
  "/services",
  ...SERVICE_SLUGS.map((slug) => `/services/${slug}`),
  "/work",
  "/built",
  "/pricing",
  AGENT_LAUNCH_PATH,
  "/about",
  "/faq",
  "/contact",
  "/book",
  ...INSIGHT_PATHS,
  "/terms",
  "/privacy",
  "/cookies",
];

export const ogLocale = (locale: Locale) => LOCALE_META[locale].ogLocale;
