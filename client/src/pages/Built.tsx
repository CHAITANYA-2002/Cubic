import type { ReactNode } from "react";
import { Link } from "wouter";
import { CheckList, MoreLink, PageHero, SectionHeader } from "@/components/site/blocks";
import { Layout } from "@/components/site/Layout";
import { BrowserFrame, KindBadge, LiveLink } from "@/components/work/ProjectCard";
import { builtDemos, builtProducts, PRODUCT_ARTICLE, SYSTEM_ICON, SYSTEM_IDS, type SystemId } from "@/data/built";
import type { Project } from "@/data/work";
import { useI18n } from "@/i18n";

/** Closes every section: the same "want this?" prompt with a call booking, plus an optional second action. */
function WantThis({ children }: { children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="card reveal mt-16 flex flex-col gap-6 md:mt-20 md:flex-row md:items-center md:justify-between">
      <div className="max-w-xl">
        <p className="display-3">{t.built.want.title}</p>
        <p className="mt-3 t-secondary">{t.built.want.text}</p>
      </div>
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-6">
        <Link href="/book" className="btn btn-primary btn-lg">{t.common.cta.bookCall}</Link>
        {children}
      </div>
    </div>
  );
}

function ProductFacts({ project }: { project: Project }) {
  const { t } = useI18n();
  const facts = t.built.products.facts[project.slug as keyof typeof t.built.products.facts] ?? [];
  return (
    <ul className="mt-5 flex flex-wrap gap-2">
      {facts.map((fact) => <li key={fact} className="chip">{fact}</li>)}
    </ul>
  );
}

function ProductFeature({ project }: { project: Project }) {
  const { t } = useI18n();
  const copy = t.work.projects[project.slug];
  const article = PRODUCT_ARTICLE[project.slug];
  return (
    <article className="reveal grid items-start gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
      <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
        <BrowserFrame project={project} eager />
      </a>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[var(--success-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--success)]">{t.built.products.badge}</span>
          <span className="text-sm t-muted">{copy.sector}</span>
        </div>
        <h3 className="display-3 mt-4">{project.name}</h3>
        <p className="mt-4 text-lg leading-relaxed t-secondary">{copy.summary}</p>
        <ProductFacts project={project} />
        <p className="mt-6 text-sm font-semibold t-primary">{t.work.built}</p>
        <CheckList items={copy.built} className="mt-3 text-[0.95rem]" />
        <div className="mt-8 flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
          <Link href="/book" className="btn btn-primary">{t.built.products.walkthrough}</Link>
          <LiveLink project={project} />
          {article && <MoreLink href={article}>{t.built.products.article}</MoreLink>}
        </div>
      </div>
    </article>
  );
}

function ProductsSection() {
  const { t } = useI18n();
  if (builtProducts.length === 0) return null;
  return (
    <section className="section-pad">
      <div className="container-w">
        <SectionHeader eyebrow={t.built.products.eyebrow} title={t.built.products.title} subtitle={t.built.products.subtitle} />
        <div className="space-y-24">
          {builtProducts.map((project) => <ProductFeature key={project.slug} project={project} />)}
        </div>
        <WantThis />
      </div>
    </section>
  );
}

function SystemCard({ id }: { id: SystemId }) {
  const { t } = useI18n();
  const item = t.built.system.items[id];
  const Icon = SYSTEM_ICON[id];
  return (
    <li className="card reveal flex flex-col">
      <Icon className="h-6 w-6 t-primary" strokeWidth={1.75} aria-hidden="true" />
      <h3 className="mt-5 text-xl font-semibold tracking-tight t-primary">{item.title}</h3>
      <p className="mt-3 flex-1 leading-relaxed t-secondary">{item.text}</p>
      {id === "booking"
        ? <MoreLink href="/book" className="mt-5 text-[0.95rem]">{item.note}</MoreLink>
        : <p className="mt-5 text-sm t-muted">{item.note}</p>}
    </li>
  );
}

function SystemSection() {
  const { t } = useI18n();
  return (
    <section className="theme-light section-pad">
      <div className="container-w">
        <SectionHeader eyebrow={t.built.system.eyebrow} title={t.built.system.title} subtitle={t.built.system.subtitle} />
        <ul className="grid gap-5 md:grid-cols-3">
          {SYSTEM_IDS.map((id) => <SystemCard key={id} id={id} />)}
        </ul>
        <WantThis>
          <MoreLink href="/contact">{t.common.cta.contactUs}</MoreLink>
        </WantThis>
      </div>
    </section>
  );
}

function DemoCard({ project }: { project: Project }) {
  const { t } = useI18n();
  const copy = t.work.projects[project.slug];
  return (
    <li className="reveal flex flex-col">
      <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
        <BrowserFrame project={project} sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, calc(100vw - 2.5rem)" />
      </a>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <KindBadge kind={project.kind} />
        <span className="text-xs t-secondary">{t.built.demos.sample}</span>
      </div>
      <h3 className="mt-3 text-xl font-semibold tracking-tight t-primary">{project.name}</h3>
      <p className="mt-1 text-sm t-muted">{copy.sector}</p>
      <p className="mt-3 flex-1 text-sm leading-relaxed t-secondary">{copy.summary}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6">
        <LiveLink project={project} />
        <MoreLink href="/book">{t.built.demos.buildMine}<span className="sr-only"> — {project.name}</span></MoreLink>
      </div>
    </li>
  );
}

function DemosSection() {
  const { t } = useI18n();
  if (builtDemos.length === 0) return null;
  return (
    <section className="section-pad">
      <div className="container-w">
        <SectionHeader eyebrow={t.built.demos.eyebrow} title={t.built.demos.title} subtitle={t.built.demos.subtitle} />
        <ul className="grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
          {builtDemos.map((project) => <DemoCard key={project.slug} project={project} />)}
        </ul>
        <WantThis>
          <span className="flex flex-wrap items-center gap-x-2 text-sm t-muted">
            {t.built.clientWork} <MoreLink href="/work" className="text-sm">{t.common.cta.seeWork}</MoreLink>
          </span>
        </WantThis>
      </div>
    </section>
  );
}

export default function Built() {
  const { t } = useI18n();
  return (
    <Layout>
      <PageHero eyebrow={t.built.eyebrow} title={t.built.title} subtitle={t.built.subtitle}>
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-7">
          <Link href="/book" className="btn btn-primary btn-lg">{t.common.cta.bookCall}</Link>
          <MoreLink href="/work">{t.common.cta.seeWork}</MoreLink>
        </div>
      </PageHero>
      <ProductsSection />
      <SystemSection />
      <DemosSection />
    </Layout>
  );
}
