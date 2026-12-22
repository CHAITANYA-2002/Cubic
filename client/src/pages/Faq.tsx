import { useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { Layout } from "@/components/site/Layout";
import { FaqList, MoreLink, PageHero } from "@/components/site/blocks";
import { useActiveIndex } from "@/components/visuals/useActiveIndex";
import { SERVICE_SLUGS } from "@/data/services";
import { useI18n, type Dict } from "@/i18n";
import { useSite } from "@/lib/site";
import { buildFaqIndex, countResults, fillCount, searchFaqIndex, type FaqResultGroup, type FaqSource } from "@shared/faq-search";

/** FAQ categories first, then each service's own FAQs, labelled with the service name. */
const faqSources = (t: Dict): FaqSource[] => [
  ...t.faq.categories.map((category) => ({ id: category.id, title: category.title, items: category.items })),
  ...SERVICE_SLUGS.map((slug) => ({
    id: `service-${slug}`,
    title: t.common.serviceNames[slug],
    href: `/services/${slug}#faq`,
    items: t.services.items[slug].faqs,
  })),
];

function FaqSearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useI18n();
  return (
    <form role="search" className="mb-12 max-w-2xl" onSubmit={(event) => event.preventDefault()}>
      <label htmlFor="faq-search" className="mb-2 block text-sm font-medium t-secondary">{t.faq.searchLabel}</label>
      <input
        id="faq-search"
        type="search"
        className="field min-h-[44px] text-base"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t.faq.searchPlaceholder}
        autoComplete="off"
        enterKeyHint="search"
      />
    </form>
  );
}

function ResultGroupTitle({ group }: { group: FaqResultGroup }) {
  const { base } = useI18n();
  if (!group.href) return <>{group.title}</>;
  // A full page load, so the browser scrolls to the service page's #faq section.
  return (
    <a href={`${base}${group.href}`} className="inline-flex items-center gap-1 hover:underline">
      {group.title} <ChevronRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden="true" />
    </a>
  );
}

function FaqSearchResults({ groups }: { groups: FaqResultGroup[] }) {
  const { t } = useI18n();
  if (groups.length === 0) {
    return (
      <div className="max-w-2xl">
        <p className="lead">{t.faq.noResults}</p>
        <MoreLink href="/contact" className="mt-5">{t.common.cta.contactUs}</MoreLink>
      </div>
    );
  }
  return (
    <div className="space-y-14">
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`${group.id}-result`}>
          <h2 id={`${group.id}-result`} className="display-3 mb-6"><ResultGroupTitle group={group} /></h2>
          <FaqList items={[...group.items]} />
        </section>
      ))}
    </div>
  );
}

export default function Faq() {
  const { t, intl } = useI18n();
  const { site } = useSite();
  const f = t.faq;
  const sections = useRef<HTMLDivElement>(null);
  const activeIndex = useActiveIndex(sections, ":scope > section", "-25% 0px -65% 0px");
  const active = f.categories[activeIndex]?.id;
  // Empty on first render, so the prerendered HTML always carries every question.
  const [query, setQuery] = useState("");
  const index = useMemo(() => buildFaqIndex(faqSources(t)), [t]);
  const groups = useMemo(() => searchFaqIndex(index, query), [index, query]);
  const searching = query.trim().length > 0;
  const status = searching ? fillCount(f.results, new Intl.NumberFormat(intl).format(countResults(groups))) : "";

  return (
    <Layout>
      <PageHero eyebrow={f.eyebrow} title={f.title} subtitle={f.subtitle} />
      <section className="pb-[var(--section-space)]">
        <div className="container-w">
          <FaqSearchBox value={query} onChange={setQuery} />
          <p role="status" aria-live="polite" className={searching ? "mb-8 text-sm t-secondary" : "sr-only"}>{status}</p>
          {searching && <FaqSearchResults groups={groups} />}
          {/* Kept mounted while searching so the section observer and anchors survive a cleared query. */}
          <div hidden={searching} className={`${searching ? "hidden" : "grid"} gap-10 lg:grid-cols-[240px_1fr] lg:gap-20`}>
            <nav aria-label={f.eyebrow} className="faq-chips">
              {f.categories.map((category) => (
                <a key={category.id} href={`#${category.id}`} aria-current={active === category.id ? "true" : undefined}>{category.title}</a>
              ))}
            </nav>
            <nav aria-label={f.eyebrow} className="hidden lg:block">
              <ul className="faq-nav sticky top-24">
                {f.categories.map((category) => (
                  <li key={category.id}>
                    <a href={`#${category.id}`} aria-current={active === category.id ? "true" : undefined}>{category.title}</a>
                  </li>
                ))}
              </ul>
            </nav>
            <div ref={sections} className="space-y-20">
              {f.categories.map((category) => (
                <section key={category.id} id={category.id} className="scroll-mt-24" aria-labelledby={`${category.id}-title`}>
                  <h2 id={`${category.id}-title`} className="display-3 mb-6">{category.title}</h2>
                  <FaqList items={category.items} />
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="theme-light section-pad">
        <div className="container-w container-narrow text-center">
          <h2 className="display-2 reveal">{f.stillTitle}</h2>
          <p className="lead reveal mx-auto mt-5">{f.stillText}</p>
          <div className="reveal mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-6">
            <Link href="/contact" className="btn btn-primary btn-lg">{t.common.cta.contactUs}</Link>
            <MoreLink href={`https://wa.me/${site.whatsapp}`} external>{t.common.cta.whatsapp}</MoreLink>
          </div>
        </div>
      </section>
    </Layout>
  );
}
