import { useRef, type CSSProperties } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { IsoArt } from "@/components/art/IsoArt";
import { SystemScene } from "@/components/home/SystemScene";
import { Layout } from "@/components/site/Layout";
import { CtaBand, Headline, MoreLink, OfferPrice, SectionHeader } from "@/components/site/blocks";
import { ProjectSteps } from "@/components/site/ProjectSteps";
import { Laptop } from "@/components/work/Laptop";
import { BrowserFrame } from "@/components/work/ProjectCard";
import { Testimonials } from "@/components/work/Testimonials";
import { WorkRail } from "@/components/work/WorkRail";
import { useScrollProgress } from "@/components/visuals/useScrollMotion";
import { SERVICE_ART, SERVICE_OFFER, SERVICE_SLUGS, type ServiceSlug } from "@/data/services";
import { projects } from "@/data/work";
import { useI18n } from "@/i18n";

/** Six builds that show the range; /work has every one. */
const FEATURED = (["superfox-roam", "yourbrand-holidays", "humorah", "abharsh", "aria-frontdesk", "helix-analytics"] as const)
  .map((slug) => projects.find((project) => project.slug === slug)!);
const PRICE_TEASER = ["website", "webapp", "ai", "marketing"] as const;

function Hero() {
  const { t } = useI18n();
  const h = t.home.hero;
  const flagship = projects[0];
  return (
    <section className="home-hero">
      <div className="hero-copy container-w pt-16 text-center md:pt-28">
        <p className="label rise">{h.eyebrow}</p>
        <h1 className="display-1 mx-auto mt-5 max-w-5xl"><Headline text={h.title} animate /></h1>
        <p className="lead rise rise-2 mx-auto mt-7">{h.subtitle}</p>
        <div className="rise rise-3 mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-7">
          <Link href="/book" className="btn btn-primary btn-lg">{h.primary}</Link>
          <MoreLink href="/work">{h.secondary}</MoreLink>
        </div>
        <p className="rise rise-4 mt-4 text-sm t-muted">{h.note}</p>
      </div>
      <div className="container-w mt-16 md:mt-24">
        <a href={flagship.liveUrl} target="_blank" rel="noopener noreferrer" className="hero-stage" aria-label={`${flagship.name} — ${h.liveCaption} — ${new URL(flagship.liveUrl).host}`}>
          <Laptop>
            <BrowserFrame project={flagship} eager sizes="(min-width: 1240px) 1000px, 90vw" />
          </Laptop>
        </a>
        <p className="mt-5 text-center text-sm t-muted">{flagship.name} · {h.liveCaption}</p>
      </div>
    </section>
  );
}

function ProofBar() {
  const { t } = useI18n();
  return (
    <div className="container-w">
      <ul className="proof-bar">
        {t.home.proofBar.map((item, index) => (
          <li key={item} className="reveal" style={{ "--d": index } as CSSProperties}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** A large statement whose words light up as it scrolls past. */
function Statement() {
  const { t } = useI18n();
  const ref = useRef<HTMLParagraphElement>(null);
  useScrollProgress(ref, 0.9, 0.55);
  const words = t.home.statement.split(" ");
  return (
    <section className="section-pad">
      <div className="container-w container-narrow">
        <p ref={ref} className="statement statement-words" style={{ "--n": words.length } as CSSProperties}>
          {words.map((word, index) => (
            <span key={`${word}-${index}`} style={{ "--i": index } as CSSProperties}>{word} </span>
          ))}
        </p>
      </div>
    </section>
  );
}

function Services() {
  const { t } = useI18n();
  return (
    <section className="theme-light section-pad">
      <div className="container-w">
        <SectionHeader eyebrow={t.home.services.eyebrow} title={t.home.services.title} />
        <ul className="service-grid">
          {SERVICE_SLUGS.map((slug, index) => (
            <ServiceCard key={slug} slug={slug} index={index} />
          ))}
        </ul>
        <div className="service-actions reveal mt-10 flex flex-wrap items-center gap-3 md:mt-12">
          <Link href="/book" className="btn btn-primary btn-lg">{t.common.cta.bookCall}</Link>
          <Link href="/pricing" className="btn btn-ghost btn-lg">{t.common.cta.seePricing}</Link>
        </div>
      </div>
    </section>
  );
}

function ServiceCard({ slug, index }: { slug: ServiceSlug; index: number }) {
  const { t } = useI18n();
  const item = t.services.items[slug];
  const name = t.common.serviceNames[slug];
  return (
    <li className="service-card reveal" style={{ "--d": index % 3 } as CSSProperties}>
      <div className="service-card-art art-panel"><IsoArt name={SERVICE_ART[slug]} /></div>
      <h3 className="mt-6 text-xl font-semibold tracking-tight t-primary">{name}</h3>
      <p className="mt-2 leading-relaxed t-secondary">{item.short}</p>
      <div className="service-card-foot">
        <OfferPrice offer={SERVICE_OFFER[slug]} className="block font-semibold t-primary" />
        <Link href={`/services/${slug}`} className="link-more" aria-label={`${t.services.index.details}: ${name}`}>
          {t.services.index.details} <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}

function SelectedWork() {
  const { t } = useI18n();
  return (
    <section className="pt-[var(--section-space)]">
      <div className="container-w">
        <SectionHeader
          eyebrow={t.home.work.eyebrow}
          title={t.home.work.title}
          subtitle={t.home.work.subtitle}
          action={<MoreLink href="/work">{t.common.cta.allWork}</MoreLink>}
        />
      </div>
      <WorkRail projects={FEATURED} />
    </section>
  );
}

function WhyUs() {
  const { t } = useI18n();
  return (
    <section className="theme-light section-pad">
      <div className="container-w">
        <SectionHeader eyebrow={t.home.why.eyebrow} title={t.home.why.title} />
        <div className="grid gap-x-12 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
          {t.home.why.items.map((item, index) => (
            <div key={item.title} className="reveal rule-top pt-6" style={{ "--d": index % 3 } as CSSProperties}>
              <h3 className="text-xl font-semibold tracking-tight t-primary">{item.title}</h3>
              <p className="mt-3 leading-relaxed t-secondary">{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingTeaser() {
  const { t } = useI18n();
  return (
    <section className="section-pad">
      <div className="container-w">
        <SectionHeader
          eyebrow={t.home.pricing.eyebrow}
          title={t.home.pricing.title}
          action={<MoreLink href="/pricing">{t.home.pricing.cta}</MoreLink>}
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRICE_TEASER.map((offer, index) => (
            <div key={offer} className="card price-tile reveal" style={{ "--d": index } as CSSProperties}>
              <p className="t-secondary">{t.common.offerNames[offer]}</p>
              <OfferPrice offer={offer} className="mt-6 block text-[1.7rem] font-semibold leading-tight tracking-tight t-primary" />
            </div>
          ))}
        </div>
        <p className="mt-5 text-sm t-muted">{t.common.price.estimateNote}</p>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <Layout>
      <Hero />
      <ProofBar />
      <Statement />
      <SystemScene />
      <Services />
      <SelectedWork />
      <ProjectSteps />
      <WhyUs />
      <Testimonials />
      <PricingTeaser />
      <CtaBand />
    </Layout>
  );
}
