import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ArticleCover } from "@/components/insights/ArticleCover";
import { Layout } from "@/components/site/Layout";
import { CtaBand, Headline } from "@/components/site/blocks";
import { articles, readingMinutes, type Article } from "@/data/insights";
import { useI18n } from "@/i18n";
import { formatDate } from "@/lib/format-date";

type Order = "newest" | "oldest";

const [featured] = articles;
const TOPICS = Array.from(new Set(articles.map((article) => article.topic)));

function Meta({ article }: { article: Article }) {
  const { t, intl } = useI18n();
  return (
    <span className="text-sm t-muted">
      <time dateTime={article.published}>{formatDate(article.published, intl, "short")}</time> · {readingMinutes(article)} {t.insights.minRead}
    </span>
  );
}

function Feature() {
  const { t } = useI18n();
  return (
    <section className="container-w pb-[var(--section-space)]">
      <Link href={`/insights/${featured.slug}`} className="journal-feature group">
        <ArticleCover article={featured} eager />
        <div>
          <p className="label">{t.insights.featured} · {featured.topic}</p>
          <h2 lang="en" dir="ltr" className="display-3 mt-4">{featured.title}</h2>
          <p lang="en" dir="ltr" className="mt-4 leading-relaxed t-secondary">{featured.excerpt}</p>
          <p className="mt-5"><Meta article={featured} /></p>
          <p className="journal-read mt-5">{t.insights.read}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" /></p>
        </div>
      </Link>
    </section>
  );
}

function Row({ article }: { article: Article }) {
  return (
    <li>
      <Link href={`/insights/${article.slug}`} className="journal-row group">
        <ArticleCover article={article} />
        <h3 lang="en" dir="ltr">{article.title}</h3>
        <p className="journal-row-meta"><span className="label">{article.topic}</span><Meta article={article} /></p>
      </Link>
    </li>
  );
}

function Latest() {
  const { t, locale } = useI18n();
  const i = t.insights;
  const [topic, setTopic] = useState<string | null>(null);
  const [order, setOrder] = useState<Order>("newest");
  // The featured guide already sits above the full list; it joins the list again once a topic is picked.
  const shown = useMemo(() => {
    const list = articles.filter((article) => (topic ? article.topic === topic : article.slug !== featured.slug));
    return order === "newest" ? list : [...list].reverse();
  }, [topic, order]);

  return (
    <section className="container-w pb-[var(--section-space)]" aria-labelledby="latest-title">
      <div className="journal-head">
        <h2 id="latest-title" className="display-3">{i.latest}</h2>
        <label className="journal-sort">
          <span>{i.sort}:</span>
          <select value={order} onChange={(event) => setOrder(event.target.value === "oldest" ? "oldest" : "newest")}>
            <option value="newest">{i.newest}</option>
            <option value="oldest">{i.oldest}</option>
          </select>
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </label>
      </div>
      <div className="journal-filter" role="group" aria-label={i.filter}>
        {[null, ...TOPICS].map((name) => (
          <button key={name ?? "all"} type="button" aria-pressed={topic === name} onClick={() => setTopic(name)}>{name ?? i.all}</button>
        ))}
      </div>
      {locale !== "en" && <p className="mt-6 rounded-md bg-[var(--surface)] p-3 text-sm t-secondary">{i.englishNote}</p>}
      <ul className="journal-list">{shown.map((article) => <Row key={article.slug} article={article} />)}</ul>
    </section>
  );
}

export default function Insights() {
  const { t } = useI18n();
  const i = t.insights;
  return (
    <Layout tone="light">
      <section className="journal-mast">
        <div className="container-w text-center">
          <p className="label rise mb-4">{i.eyebrow}</p>
          <h1 className="display-2 mx-auto max-w-3xl"><Headline text={i.title} animate /></h1>
          <p className="lead rise rise-2 mx-auto mt-6 max-w-2xl">{i.subtitle}</p>
        </div>
      </section>
      <Feature />
      <Latest />
      <CtaBand title={i.ctaTitle} text={i.ctaText} />
    </Layout>
  );
}
