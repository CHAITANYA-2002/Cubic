import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { Layout } from "@/components/site/Layout";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { articles, readingMinutes, type Article } from "@/data/insights";
import { useI18n } from "@/i18n";

export const formatDate = (iso: string, intl: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(intl, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function ArticleCard({ article }: { article: Article }) {
  const { t, intl } = useI18n();
  return (
    <li className="reveal">
      <Link href={`/insights/${article.slug}`} className="insight-card group">
        <img src={article.cover.src} alt="" className="insight-card-img" loading="lazy" decoding="async" />
        <p className="label mb-4">
          <span>{article.topic}</span>
          <span aria-hidden="true"> · </span>
          <span>{readingMinutes(article)} {t.insights.minRead}</span>
        </p>
        <h2 lang="en" dir="ltr" className="text-2xl font-semibold leading-snug t-primary md:text-[1.65rem]">{article.title}</h2>
        <p lang="en" dir="ltr" className="mt-4 leading-relaxed t-secondary">{article.excerpt}</p>
        <p className="mt-auto flex items-center justify-between gap-4 pt-8 text-sm">
          <time dateTime={article.published} className="t-muted">{formatDate(article.published, intl)}</time>
          <span className="inline-flex items-center gap-1 font-medium t-primary">
            {t.insights.read}
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100" aria-hidden="true" />
          </span>
        </p>
      </Link>
    </li>
  );
}

export default function Insights() {
  const { t, locale } = useI18n();
  const i = t.insights;
  return (
    <Layout>
      <PageHero eyebrow={i.eyebrow} title={i.title} subtitle={i.subtitle} />
      <section className="pb-[var(--section-space)]">
        <div className="container-w">
          {locale !== "en" && <p className="mb-8 rounded-md bg-[var(--bg-subtle)] p-3 text-sm t-secondary">{i.englishNote}</p>}
          <ul className="grid gap-5 md:grid-cols-2">
            {articles.map((article) => <ArticleCard key={article.slug} article={article} />)}
          </ul>
        </div>
      </section>
      <CtaBand title={i.ctaTitle} text={i.ctaText} />
    </Layout>
  );
}
