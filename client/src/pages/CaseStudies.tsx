import { useMemo, useState } from "react";
import { Layout } from "@/components/site/Layout";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { LivePlayer } from "@/components/work/LivePlayer";
import { Testimonials } from "@/components/work/Testimonials";
import { WorkCard } from "@/components/work/WorkCard";
import { projects, SERVICE_LINES, type Project, type ServiceLine } from "@/data/work";
import { useI18n } from "@/i18n";

export default function CaseStudies() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<ServiceLine | "all">("all");
  const [playing, setPlaying] = useState<Project | null>(null);
  const shown = useMemo(() => (filter === "all" ? projects : projects.filter((project) => project.lines.includes(filter))), [filter]);
  const tabs = [{ id: "all" as const, label: `${t.work.filterAll} (${projects.length})` }, ...SERVICE_LINES.map((line) => ({ id: line.id, label: t.work.lines[line.id] }))];

  return (
    <Layout>
      <PageHero eyebrow={t.work.eyebrow} title={t.work.title} subtitle={t.work.subtitle} />
      <div className="sticky top-14 z-30 border-b border-[var(--line)] bg-[var(--header-bg)] backdrop-blur-xl">
        <div className="container-w flex gap-2 overflow-x-auto py-3 [scrollbar-width:none]" role="group" aria-label={t.work.filterLabel}>
          {tabs.map((tab) => (
            <button key={tab.id} type="button" aria-pressed={filter === tab.id} onClick={() => setFilter(tab.id)} className="filter-pill">{tab.label}</button>
          ))}
        </div>
      </div>
      <section className="pb-[var(--section-space)] pt-12 md:pt-16">
        <div className="container-w work-grid">
          {/* An odd count opens with a full-width card, so the grid never ends on a gap. */}
          {shown.map((project, index) => (
            <WorkCard key={project.slug} project={project} wide={index === 0 && shown.length % 2 === 1} eager={index < 3} onPlay={setPlaying} />
          ))}
        </div>
      </section>
      <Testimonials />
      <CtaBand title={t.work.ctaTitle} text={t.work.ctaText} />
      {playing && <LivePlayer project={playing} onClose={() => setPlaying(null)} />}
    </Layout>
  );
}
