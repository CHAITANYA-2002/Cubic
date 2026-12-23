import { useState } from "react";
import { Layout } from "@/components/site/Layout";
import { CheckList, CtaBand, Fold, PageHero } from "@/components/site/blocks";
import { BrowserFrame, KindBadge, LiveLink } from "@/components/work/ProjectCard";
import { Testimonials } from "@/components/work/Testimonials";
import { projects, SERVICE_LINES, type Project, type ServiceLine } from "@/data/work";
import { useI18n } from "@/i18n";

function ProjectFeature({ project, eager }: { project: Project; eager: boolean }) {
  const { t } = useI18n();
  const copy = t.work.projects[project.slug];
  return (
    <article id={project.slug} className="project-feature reveal scroll-mt-36">
      <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
        <BrowserFrame project={project} eager={eager} />
      </a>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <KindBadge kind={project.kind} />
        <span className="text-sm t-muted">{copy.sector}</span>
      </div>
      <h2 className="display-3 mt-3">{project.name}</h2>
      <p className="mt-3 leading-relaxed t-secondary">{copy.summary}</p>
      <LiveLink project={project} className="mt-2 text-base" />
      <Fold title={t.work.details} className="mt-3">
        <p>{copy.problem}</p>
        <CheckList items={copy.built} className="mt-5" />
        <p className="mt-5"><span className="font-semibold t-primary">{t.work.tryThis}:</span> {copy.tryThis}</p>
        <p className="mt-5 text-sm t-muted" dir="ltr">{project.stack.join(" · ")}</p>
      </Fold>
    </article>
  );
}

export default function CaseStudies() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<ServiceLine | "all">("all");
  const shown = filter === "all" ? projects : projects.filter((project) => project.lines.includes(filter));
  const tabs = [{ id: "all" as const, label: `${t.work.filterAll} (${projects.length})` }, ...SERVICE_LINES.map((line) => ({ id: line.id, label: t.work.lines[line.id] }))];

  return (
    <Layout>
      <PageHero eyebrow={t.work.eyebrow} title={t.work.title} subtitle={t.work.subtitle} />
      <div className="sticky top-14 z-30 border-b border-[var(--line)] bg-[var(--header-bg)] backdrop-blur-xl">
        <div className="container-w flex gap-2 overflow-x-auto py-3 [scrollbar-width:none]" role="group" aria-label={t.work.filterLabel}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className="filter-pill"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <section className="section-pad">
        <div className="container-w grid items-start gap-x-12 gap-y-20 md:grid-cols-2 lg:gap-x-16 lg:gap-y-28">
          {shown.map((project, index) => <ProjectFeature key={project.slug} project={project} eager={index < 2} />)}
        </div>
      </section>
      <Testimonials />
      <CtaBand title={t.work.ctaTitle} text={t.work.ctaText} />
    </Layout>
  );
}
