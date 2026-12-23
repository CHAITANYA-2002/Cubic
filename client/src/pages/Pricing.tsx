import { Link } from "wouter";
import type { OfferId } from "@shared/site";
import { CurrencySelect } from "@/components/site/Preferences";
import { Layout } from "@/components/site/Layout";
import { Estimator } from "@/components/pricing/Estimator";
import { CtaBand, FaqList, Fold, Headline, OfferPrice, PageHero } from "@/components/site/blocks";
import { useI18n } from "@/i18n";
import { useSite } from "@/lib/site";

const ROWS: Array<Exclude<OfferId, "diagnostic">> = ["landing", "website", "webapp", "ai", "uiux", "marketing", "care", "fractional"];
const PROTOTYPE_ROWS: ReadonlySet<OfferId> = new Set<OfferId>(["website", "webapp", "ai", "uiux"]);

export default function Pricing() {
  const { t } = useI18n();
  const { currency } = useSite();
  const p = t.pricing;

  return (
    <Layout>
      <PageHero eyebrow={p.eyebrow} title={p.title} subtitle={p.subtitle}>
        <p className="text-sm t-secondary">{t.common.prefs.currencyNote} <strong className="t-primary">{currency}</strong> · {t.common.price.vatNote}</p>
      </PageHero>
      <div className="container-w -mt-4 mb-10">
        <Link href="/agent-launch" className="card flex flex-col gap-2 p-5 transition-colors hover:border-[var(--accent-primary)] sm:flex-row sm:items-center sm:justify-between md:p-6">
          <span className="t-secondary">{t.common.agentLaunchCallout}</span>
          <span className="link-more shrink-0">{t.common.agentLaunchCta} →</span>
        </Link>
      </div>

      <section className="pb-[var(--section-space)] pt-6">
        <div className="container-w">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm t-secondary">{t.common.prefs.currencyNote}</p>
            <CurrencySelect id="pricing-currency" visibleLabel />
          </div>
          <div className="reveal overflow-hidden rounded-[var(--card-radius)] bg-[var(--surface)]">
            <table className="w-full text-start">
              <caption className="sr-only">{p.title}</caption>
              <thead className="hidden border-b border-[var(--line)] text-sm md:table-header-group">
                <tr>
                  <th scope="col" className="px-7 py-5 text-start font-medium t-muted">{p.table.service}</th>
                  <th scope="col" className="px-7 py-5 text-start font-medium t-muted">{p.table.price}</th>
                  <th scope="col" className="px-7 py-5 text-start font-medium t-muted">{p.table.timeline}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {ROWS.map((offer) => (
                  <tr key={offer} className="flex flex-col gap-1 px-5 py-5 md:table-row md:p-0">
                    <th scope="row" className="text-start font-normal md:px-7 md:py-6">
                      <span className="block text-lg font-semibold tracking-tight t-primary">{t.common.offerNames[offer]}</span>
                      <span className="mt-1 block text-sm t-secondary">{p.offers[offer].detail}</span>
                    </th>
                    <td className="md:px-7 md:py-6"><OfferPrice offer={offer} className="text-lg font-semibold t-primary" /></td>
                    <td className="text-sm t-secondary md:px-7 md:py-6">
                      <span className={offer === "landing" ? "font-semibold text-[var(--brand)]" : undefined}>{p.offers[offer].timeline}</span>
                      {PROTOTYPE_ROWS.has(offer) && (
                        <span className="mt-1.5 block w-fit whitespace-nowrap rounded-full border border-[var(--brand)] px-2.5 py-0.5 text-xs font-medium text-[var(--brand)]">⚡ {p.speed.badge}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm t-secondary">{t.common.price.estimateNote}</p>
        </div>
      </section>

      <section className="pb-[var(--section-space)]">
        <div className="container-w">
          <div className="reveal grid gap-8 card-accent p-7 md:grid-cols-[1.4fr_1fr] md:p-12">
            <div>
              <p className="label mb-3">{p.diagnostic.eyebrow}</p>
              <h2 className="display-2"><Headline text={p.diagnostic.title} /></h2>
              <p className="mt-4 leading-relaxed t-secondary">{p.diagnostic.text}</p>
            </div>
            <div className="flex flex-col justify-center rounded-2xl bg-[var(--bg-primary)] p-7">
              <OfferPrice offer="diagnostic" className="text-4xl font-semibold tracking-tight t-primary" />
              <p className="mt-1 text-sm t-secondary">{t.common.price.fixed}</p>
              <Link href="/contact?estimate=diagnostic" className="btn btn-primary btn-lg mt-6">{p.diagnostic.cta}</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="pb-[var(--section-space)]">
        <div className="container-w">
          <Estimator offers={ROWS} />
        </div>
      </section>

      <section className="section-pad section-subtle">
        <div className="container-w grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
          <h2 className="display-2 reveal"><Headline text={p.termsTitle} /></h2>
          <div>
            <FaqList items={p.terms.map(({ title, text }) => ({ q: title, a: text }))} />
            <Fold title={p.notIncluded.title}>
              <ul className="list-disc space-y-2 ps-5">{p.notIncluded.items.map((item) => <li key={item}>{item}</li>)}</ul>
            </Fold>
          </div>
        </div>
      </section>

      <CtaBand />
    </Layout>
  );
}
