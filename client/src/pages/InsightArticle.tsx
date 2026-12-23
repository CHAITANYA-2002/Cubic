import { Link, useParams } from "wouter";
import { ArrowLeft, Check } from "lucide-react";
import { Layout } from "@/components/site/Layout";
import { CtaBand, FaqList, Headline, MoreLink } from "@/components/site/blocks";
import { ArticleCover } from "@/components/insights/ArticleCover";
import { ArticleSections, sectionId } from "@/components/insights/ArticleBody";
import { findArticle, readingMinutes, relatedArticles } from "@/data/insights";
import { useI18n } from "@/i18n";
import { formatDate } from "@/lib/format-date";
import NotFound from "./not-found";

export default function InsightArticle() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { t, locale, intl } = useI18n();
  const i = t.insights;
  const article = findArticle(slug);
  if (!article) return <NotFound />;
  const related = relatedArticles(article);

  return (
    <Layout tone="light">
      <div className="reading-progress" aria-hidden="true" />
      <article>
        <header className="container-w pb-10 pt-12 md:pt-20">
          <Link href="/insights" className="mb-8 flex min-h-11 w-fit items-center gap-2 text-sm t-secondary hover:t-primary">
            <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />{i.back}
          </Link>
          <p className="label rise mb-4">{article.topic}</p>
          <h1 lang="en" dir="ltr" className="display-2 max-w-4xl"><Headline text={article.title} animate /></h1>
          <p lang="en" dir="ltr" className="lead rise rise-2 mt-6 max-w-2xl">{article.description}</p>
          <p className="rise rise-3 mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm t-muted">
            <span>{i.by} {i.author}</span>
            <span aria-hidden="true">·</span>
            <span>{i.published} <time dateTime={article.published}>{formatDate(article.published, intl)}</time></span>
            {article.updated && <><span aria-hidden="true">·</span><span>{i.updated} <time dateTime={article.updated}>{formatDate(article.updated, intl)}</time></span></>}
            <span aria-hidden="true">·</span>
            <span>{readingMinutes(article)} {i.minRead}</span>
          </p>
          <ArticleCover article={article} alt={article.cover.alt} eager className="article-cover mt-10" />
        </header>

        <div className="container-w grid gap-12 pb-[var(--section-space)] lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-20">
          <div lang="en" dir="ltr" className="min-w-0 max-w-3xl">
            {locale !== "en" && <p className="mb-8 rounded-md bg-[var(--bg-subtle)] p-3 text-sm t-secondary" lang={locale} dir="auto">{i.englishNote}</p>}
            <aside className="rounded-xl border border-[var(--line)] p-6">
              <p className="label mb-4" lang={locale} dir="auto">{i.inShort}</p>
              <ul className="space-y-3">
                {article.takeaways.map((item) => (
                  <li key={item} className="flex gap-3 t-secondary">
                    <Check className="mt-1 h-4 w-4 shrink-0 t-primary" strokeWidth={2.25} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </aside>
            <ArticleSections sections={article.sections} />
            {article.faqs.length > 0 && (
              <section className="mt-16">
                <h2 className="article-h2" lang={locale} dir="auto">{i.faqTitle}</h2>
                <FaqList items={article.faqs} />
              </section>
            )}
            <p className="mt-12 border-t border-[var(--line)] pt-6 text-sm t-secondary" lang={locale} dir="auto">
              {i.service}: <MoreLink href={`/services/${article.service}`}>{t.common.serviceNames[article.service]}</MoreLink>
            </p>
          </div>

          <nav aria-label={article.title} className="hidden lg:block">
            <ul className="faq-nav article-toc sticky top-24" lang="en" dir="ltr">
              {article.sections.map((section) => (
                <li key={section.heading}><a href={`#${sectionId(section.heading)}`}>{section.heading}</a></li>
              ))}
            </ul>
          </nav>
        </div>
      </article>

      {related.length > 0 && (
        <section className="pb-[var(--section-space)]">
          <div className="container-w">
            <h2 className="display-3 mb-8">{i.related}</h2>
            <ul className="grid gap-5 md:grid-cols-2">
              {related.map((other) => (
                <li key={other.slug}>
                  <Link href={`/insights/${other.slug}`} className="insight-card group">
                    <ArticleCover article={other} className="insight-card-img" />
                    <p className="label mb-4">{other.topic} · {readingMinutes(other)} {i.minRead}</p>
                    <h3 lang="en" dir="ltr" className="text-xl font-semibold leading-snug t-primary">{other.title}</h3>
                    <p lang="en" dir="ltr" className="mt-3 leading-relaxed t-secondary">{other.excerpt}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <CtaBand title={i.ctaTitle} text={i.ctaText} />
    </Layout>
  );
}
