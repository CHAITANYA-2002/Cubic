import { IsoArt } from "@/components/art/IsoArt";
import { Layout } from "@/components/site/Layout";
import { CtaBand, Fold, Headline, PageHero, SectionHeader } from "@/components/site/blocks";
import { useI18n } from "@/i18n";

// The founder's personal site: who is behind the studio, with their wider work.
const FOUNDER_SITE = "https://chaitanyakhurana.com";

/** Design it, build it, look after it: the three jobs one person does here. */
const TRIO = ["design", "website", "support"] as const;

export default function About() {
  const { t } = useI18n();
  const a = t.about;
  return (
    <Layout>
      <PageHero eyebrow={a.eyebrow} title={a.title} subtitle={a.intro} figure={<div className="hero-trio">{TRIO.map((name) => <IsoArt key={name} name={name} />)}</div>} />

      <section className="section-pad">
        <div className="container-w grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="display-2 reveal"><Headline text={a.storyTitle} /></h2>
            <div className="reveal mt-8 space-y-6 text-[1.2rem] leading-relaxed t-secondary">
              {a.story.slice(0, 2).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </div>
          <aside className="reveal space-y-12">
            <div>
              <p className="text-sm font-semibold t-muted">{a.founderTitle}</p>
              <div className="mt-4 flex items-center gap-4">
                <span className="monogram" aria-hidden="true">CK</span>
                <div>
                  <p className="text-lg font-semibold tracking-tight t-primary">{a.founderName}</p>
                  <p className="text-sm t-secondary">{a.founderRole}</p>
                </div>
              </div>
              <a
                href={FOUNDER_SITE}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold t-primary underline decoration-[#D6A77A]/50 underline-offset-4 hover:decoration-[#D6A77A]"
              >
                chaitanyakhurana.com <span aria-hidden="true">↗</span>
              </a>
            </div>
            <Fold title={a.backgroundTitle}>
              <ol className="space-y-5 border-s border-[#D6A77A]/30 ps-5">
                {a.background.map((step) => (
                  <li key={`${step.org}-${step.period}`} className="relative">
                    <span aria-hidden="true" className="absolute -start-[1.6rem] top-1.5 h-2 w-2 rounded-full bg-[#D6A77A]" />
                    <p className="text-xs font-semibold uppercase tracking-wide t-muted">{step.period}</p>
                    <p className="mt-1 font-semibold tracking-tight t-primary">
                      {step.role} <span className="font-normal t-secondary">· {step.org}</span>
                    </p>
                    <p className="mt-1 text-[0.9rem] leading-relaxed t-secondary">{step.note}</p>
                  </li>
                ))}
              </ol>
            </Fold>
            <div>
              <p className="text-sm font-semibold t-muted">{a.factsTitle}</p>
              <dl className="fact-list mt-4">
                {a.facts.map((fact) => (
                  <div key={fact.label}>
                    <dt className="t-secondary">{fact.label}</dt>
                    <dd className="text-end font-medium t-primary">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>
        </div>
      </section>

      <section className="section-pad section-subtle">
        <div className="container-w">
          <SectionHeader title={a.principlesTitle} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {a.principles.map((principle) => (
              <div key={principle.title} className="card reveal">
                <h3 className="text-lg font-semibold tracking-tight t-primary">{principle.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed t-secondary">{principle.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
    </Layout>
  );
}
