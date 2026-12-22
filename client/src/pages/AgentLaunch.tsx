import { Link } from "wouter";
import { ArrowUpRight, Check, X } from "lucide-react";
import { Layout } from "@/components/site/Layout";
import { CheckList, FaqList, MoreLink, PageHero, SectionHeader } from "@/components/site/blocks";
import { ContactForm } from "@/components/ContactForm";
import { agentLaunch as a } from "@/data/agent-launch";
import { useI18n } from "@/i18n";

type Tier = typeof a.tiers.core;

function TierCard({ tier, featured = false }: { tier: Tier; featured?: boolean }) {
  return (
    <article className={`agent-tier card reveal ${featured ? "agent-tier-featured" : ""}`}>
      {featured && <p className="agent-tier-badge">{a.tiers.popular}</p>}
      <h3 className="text-2xl font-semibold tracking-tight t-primary">{tier.name}</h3>
      <p className="mt-1 t-secondary">{tier.for}</p>
      <p className="mt-6 text-4xl font-semibold tracking-tight t-primary" dir="ltr">{tier.price}</p>
      <p className="mt-1 text-sm t-muted">{tier.weeks} · {a.tiers.paymentNote}</p>
      <CheckList items={tier.items} className="mt-6" />
      <Link href="/book" className={`btn ${featured ? "btn-primary" : "btn-ghost"} mt-8 w-full justify-center`}>{a.hero.primaryCta}</Link>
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
          <a href="#tiers" className="btn btn-ghost btn-lg">{a.hero.secondaryCta}</a>
          <MoreLink href="#describe">{a.hero.asyncCta}</MoreLink>
        </div>
      </PageHero>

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
          <div className="grid gap-5 lg:grid-cols-2">
            <TierCard tier={a.tiers.core} featured />
            <TierCard tier={a.tiers.plus} />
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
          <div className="grid gap-5 lg:grid-cols-2">
            <Timeline title={a.how.coreTitle} steps={a.how.core} />
            <Timeline title={a.how.plusTitle} steps={a.how.plus} />
          </div>
          <p className="mt-6 text-sm t-muted">{a.how.delayNote}</p>
        </div>
      </section>

      <section className="theme-light section-pad">
        <div className="container-w">
          <SectionHeader eyebrow={a.proof.eyebrow} title={a.proof.title} subtitle={a.proof.subtitle} />
          <ul className="grid gap-5 lg:grid-cols-3">
            {a.proof.cards.map((card) => (
              <li key={card.slug} className="card reveal flex flex-col overflow-hidden">
                <img src={card.image} alt={card.name} width={1280} height={800} loading="lazy" decoding="async" className="aspect-[16/10] w-full object-cover object-top" />
                <div className="flex flex-1 flex-col p-6">
                  <p className="label mb-3">{card.kind === "client" ? a.proof.clientLabel : a.proof.demoLabel}</p>
                  <h3 className="text-xl font-semibold tracking-tight t-primary">{card.name}</h3>
                  <p className="mt-2 t-secondary">{card.text}</p>
                  <p className="mt-4 text-sm t-secondary"><strong className="t-primary">{a.proof.tryThis}:</strong> {card.tryThis}</p>
                  <a href={card.url} target="_blank" rel="noopener noreferrer" className="link-more mt-auto pt-5">
                    {a.proof.open} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-6 t-secondary">{a.proof.chatNote} {a.proof.closing}</p>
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
