import type { CSSProperties } from "react";
import { Link } from "wouter";
import { ArrowUpRight, BarChart3, Check, MessageSquareText, Workflow, X, type LucideIcon } from "lucide-react";
import { Layout } from "@/components/site/Layout";
import { CheckList, FaqList, MoreLink, PageHero, SectionHeader } from "@/components/site/blocks";
import { ContactForm } from "@/components/ContactForm";
import { agentLaunch as a, type LaunchSystem } from "@/data/agent-launch";
import { useI18n } from "@/i18n";

type Tier = { name: string; price: string; weeks: string; for: string; items: string[] };

const SYSTEM_ICON: Record<LaunchSystem["key"], LucideIcon> = {
  frontdesk: MessageSquareText,
  operations: Workflow,
  revenue: BarChart3,
};

/** One launchable system: what it is, what it does, what changes, and its live demo(s). */
function SystemRow({ system, index }: { system: LaunchSystem; index: number }) {
  const Icon = SYSTEM_ICON[system.key];
  const media = system.demos.length > 1 ? "launch-media launch-media-pair" : "launch-media";
  return (
    <article className={`launch-row reveal ${index % 2 ? "launch-row-flip" : ""}`} aria-labelledby={`launch-${system.key}`}>
      <div className={media}>
        {system.demos.map((demo) => (
          <a key={demo.url} href={demo.url} target="_blank" rel="noopener noreferrer" className="launch-shot" tabIndex={-1} aria-hidden="true">
            <img src={demo.image} alt="" width={1280} height={800} loading="lazy" decoding="async" />
          </a>
        ))}
      </div>
      <div className="launch-copy">
        <div className="flex flex-wrap items-center gap-3">
          <span className="launch-chip"><Icon className="h-4 w-4" aria-hidden="true" />{system.label}</span>
          <span className="launch-price">{system.price}</span>
        </div>
        <h3 id={`launch-${system.key}`} className="display-3 mt-5">{system.title}</h3>
        <p className="lead mt-4">{system.text}</p>
        <div className="mt-7 grid gap-7 md:grid-cols-2">
          <div>
            <p className="label mb-3">{a.launch.doesTitle}</p>
            <CheckList items={system.does} />
          </div>
          <div>
            <p className="label mb-3">{a.launch.changesTitle}</p>
            <p className="t-secondary">{system.changes}</p>
            <p className="mt-3 text-sm t-muted">{system.fit}</p>
          </div>
        </div>
        <ul className="mt-7 space-y-4">
          {system.demos.map((demo) => (
            <li key={demo.url} className="launch-demo">
              <p className="label mb-1">{a.launch.demoLabel}</p>
              <p className="font-semibold t-primary">{demo.name} <span className="font-normal t-muted">· {demo.text}</span></p>
              <p className="mt-1 text-sm t-secondary"><strong className="t-primary">{a.launch.tryThis}:</strong> {demo.tryThis}</p>
              <a href={demo.url} target="_blank" rel="noopener noreferrer" className="link-more">
                {a.launch.open}<span className="sr-only"> — {demo.name}</span> <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

function TierCard({ tier, featured = false, note }: { tier: Tier; featured?: boolean; note?: string }) {
  return (
    <article className={`agent-tier card reveal ${featured ? "agent-tier-featured" : ""}`}>
      {featured && <p className="agent-tier-badge">{a.tiers.popular}</p>}
      <h3 className="text-2xl font-semibold tracking-tight t-primary">{tier.name}</h3>
      <p className="mt-1 t-secondary">{tier.for}</p>
      <p className="mt-6 text-4xl font-semibold tracking-tight t-primary" dir="ltr"><span className="mb-1 block text-base font-normal tracking-normal t-secondary">{a.tiers.from}</span><span className="whitespace-nowrap">{tier.price}</span></p>
      <p className="mt-1 text-sm t-muted">{tier.weeks} · {a.tiers.paymentNote}</p>
      {note && <p className="mt-3 text-sm t-secondary">{note}</p>}
      <CheckList items={tier.items} className="mt-6" />
      <Link href="/book" className={`btn ${featured ? "btn-primary" : "btn-ghost"} w-full justify-center`}>{a.hero.primaryCta}</Link>
    </article>
  );
}

function Timeline({ title, steps }: { title: string; steps: ReadonlyArray<{ week: string; text: string }> }) {
  return (
    <div className="card reveal p-6 md:p-8">
      <h3 className="text-lg font-semibold t-primary">{title}</h3>
      <ol className="agent-steps mt-6">
        {steps.map((step) => (
          <li key={step.week}>
            <span className="agent-step-week">{step.week}</span>
            <span className="t-secondary">{step.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function AgentLaunch() {
  const { locale } = useI18n();

  return (
    <Layout>
      <PageHero eyebrow={a.hero.eyebrow} title={a.hero.title} subtitle={a.hero.subtitle}>
        {locale !== "en" && <p className="mb-6 rounded-md bg-[var(--bg-subtle)] p-3 text-sm t-secondary" dir="auto">{a.englishNote}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/book" className="btn btn-primary btn-lg">{a.hero.primaryCta}</Link>
          <a href="#launch" className="btn btn-ghost btn-lg">{a.hero.secondaryCta}</a>
          <MoreLink href="#describe">{a.hero.asyncCta}</MoreLink>
        </div>
      </PageHero>

      <section id="launch" className="section-pad pt-0 scroll-mt-20">
        <div className="container-w">
          <SectionHeader eyebrow={a.launch.eyebrow} title={a.launch.title} subtitle={a.launch.subtitle} />
          <div className="space-y-6">
            {a.launch.systems.map((system, index) => <SystemRow key={system.key} system={system} index={index} />)}
          </div>
          <p className="mt-6 t-secondary">{a.launch.chatNote}</p>
        </div>
      </section>

      <section className="theme-light section-pad">
        <div className="container-w">
          <SectionHeader eyebrow={a.flow.eyebrow} title={a.flow.title} subtitle={a.flow.subtitle} />
          <ol className="launch-flow">
            {a.flow.steps.map((step, index) => (
              <li key={step.title} className="launch-flow-step reveal" style={{ "--d": index } as CSSProperties}>
                <span className="launch-flow-num" aria-hidden="true">{index + 1}</span>
                <p className="label mt-5">{step.system}</p>
                <h3 className="mt-2 text-xl font-semibold tracking-tight t-primary">{step.title}</h3>
                <p className="mt-2 t-secondary">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 t-secondary">{a.flow.note} <a href="#tiers" className="underline underline-offset-4 t-primary">{a.flow.tiersLink}</a></p>
        </div>
      </section>

      <section className="section-pad">
        <div className="container-w">
          <div className="launch-flagship reveal">
            <a href={a.flagship.url} target="_blank" rel="noopener noreferrer" className="launch-shot" tabIndex={-1} aria-hidden="true">
              <img src={a.flagship.image} alt="" width={1280} height={800} loading="lazy" decoding="async" />
            </a>
            <div>
              <p className="label mb-3">{a.flagship.eyebrow}</p>
              <h2 className="display-2">{a.flagship.title}</h2>
              <p className="mt-5 text-sm font-medium t-muted">{a.flagship.label}</p>
              <h3 className="mt-1 text-2xl font-semibold tracking-tight t-primary">{a.flagship.name}</h3>
              <p className="lead mt-4">{a.flagship.text}</p>
              <CheckList items={a.flagship.points} className="mt-6" />
              <p className="mt-6 text-sm t-secondary"><strong className="t-primary">{a.launch.tryThis}:</strong> {a.flagship.tryThis}</p>
              <MoreLink href={a.flagship.url} external className="mt-2">{a.flagship.open}</MoreLink>
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad pt-0">
        <div className="container-w grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
          <div>
            <p className="label mb-4 reveal">{a.problem.eyebrow}</p>
            <h2 className="display-2 reveal">{a.problem.title}</h2>
          </div>
          <div className="reveal">
            <p className="lead">{a.problem.text}</p>
            <CheckList items={a.problem.points} className="mt-8" />
          </div>
        </div>
      </section>

      <section id="tiers" className="theme-light section-pad scroll-mt-20">
        <div className="container-w">
          <SectionHeader eyebrow={a.tiers.eyebrow} title={a.tiers.title} subtitle={a.tiers.subtitle} />
          <div className="grid gap-5 lg:grid-cols-3">
            <TierCard tier={a.tiers.core} featured />
            <TierCard tier={a.tiers.plus} />
            <TierCard tier={a.tiers.suite} note={a.tiers.suiteNote} />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="card reveal p-6 md:p-8">
              <h3 className="text-lg font-semibold t-primary">{a.tiers.excludedTitle}</h3>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {a.tiers.excluded.map((item) => (
                  <li key={item} className="flex gap-3 t-secondary">
                    <X className="mt-1 h-4 w-4 shrink-0 t-muted" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card reveal flex flex-col gap-5 p-6 md:p-8">
              <p className="t-secondary">{a.tiers.diagnostic}</p>
              <p className="t-secondary">{a.tiers.custom}</p>
              <MoreLink href="/services/ai-solutions">{a.tiers.customCta}</MoreLink>
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad">
        <div className="container-w">
          <SectionHeader eyebrow={a.compare.eyebrow} title={a.compare.title} subtitle={a.compare.subtitle} />
          <div className="grid gap-5 lg:grid-cols-3">
            {a.compare.options.map((option) => (
              <article key={option.name} className="card reveal flex flex-col p-6 md:p-8">
                <h3 className="text-lg font-semibold t-primary">{option.name}</h3>
                <p className="mt-3 text-xl font-semibold tracking-tight t-primary">{option.price}</p>
                <p className="mt-4 t-secondary">{option.text}</p>
                <p className="mt-auto pt-6 text-sm t-primary">{option.best}</p>
              </article>
            ))}
          </div>
          <p className="mt-6 text-sm t-muted">{a.compare.note}</p>
        </div>
      </section>

      <section className="section-pad pt-0">
        <div className="container-w">
          <SectionHeader eyebrow={a.how.eyebrow} title={a.how.title} />
          <div className="card reveal mb-5 p-6 md:p-8">
            <h3 className="text-lg font-semibold t-primary">{a.how.beforeLabel}</h3>
            <ol className="mt-5 grid gap-4 md:grid-cols-3">
              {a.how.before.map((step, index) => (
                <li key={step} className="flex items-start gap-3 t-secondary">
                  <span className="agent-step-num" aria-hidden="true">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <Timeline title={a.how.coreTitle} steps={a.how.core} />
            <Timeline title={a.how.plusTitle} steps={a.how.plus} />
            <Timeline title={a.how.suiteTitle} steps={a.how.suite} />
          </div>
          <p className="mt-6 text-sm t-muted">{a.how.delayNote}</p>
        </div>
      </section>

      <section className="section-pad">
        <div className="container-w grid gap-10 lg:grid-cols-2 lg:gap-20">
          <div className="reveal">
            <p className="label mb-4">{a.builder.eyebrow}</p>
            <h2 className="display-3">{a.builder.name}</h2>
            <p className="mt-1 t-muted">{a.builder.role} · {a.builder.location}</p>
            <p className="lead mt-6">{a.builder.text}</p>
            <MoreLink href="/about" className="mt-6">{a.builder.more}</MoreLink>
          </div>
          <div>
            <p className="label mb-4 reveal">{a.terms.eyebrow}</p>
            <h2 className="display-3 reveal">{a.terms.title}</h2>
            <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {a.terms.items.map((item) => (
                <div key={item.title} className="reveal">
                  <dt className="flex items-center gap-2 font-semibold t-primary"><Check className="h-4 w-4" aria-hidden="true" />{item.title}</dt>
                  <dd className="mt-1 text-sm t-secondary">{item.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="theme-light section-pad">
        <div className="container-w grid gap-10 lg:grid-cols-[280px_1fr] lg:gap-20">
          <div>
            <p className="label mb-4">{a.faqEyebrow}</p>
            <h2 className="display-3">{a.faqTitle}</h2>
          </div>
          <FaqList items={a.faq} />
        </div>
      </section>

      <section id="describe" className="cta-band section-pad scroll-mt-20" aria-labelledby="agent-cta-title">
        <div className="container-w grid items-start gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div className="lg:sticky lg:top-28">
            <h2 id="agent-cta-title" className="display-2 reveal">{a.cta.title}</h2>
            <p className="lead reveal mt-6">{a.cta.text}</p>
            <Link href="/book" className="btn btn-primary btn-lg reveal mt-8">{a.cta.primary}</Link>
          </div>
          <div className="card cta-form reveal p-6 md:p-8">
            <h3 className="mb-6 text-xl font-semibold tracking-tight t-primary">{a.cta.formTitle}</h3>
            <ContactForm compact idPrefix="agent-" defaultService="ai-solutions" messagePlaceholder={a.cta.formHint} />
          </div>
        </div>
      </section>
    </Layout>
  );
}
