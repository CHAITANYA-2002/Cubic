import { useEffect, useState } from "react";
import { Clock, Mail, MessageCircle, Phone } from "lucide-react";
import { OFFER_IDS, type OfferId } from "@shared/site";
import { isServiceSlug, type ServiceSlug } from "@/data/services";
import { Layout } from "@/components/site/Layout";
import { PageHero } from "@/components/site/blocks";
import { ContactForm } from "@/components/ContactForm";
import { AvailabilityBadge } from "@/components/site/AvailabilityBadge";
import { useI18n } from "@/i18n";
import { useSite } from "@/lib/site";

type Prefill = { key: string; service?: ServiceSlug; offers: OfferId[] };

const EMPTY: Prefill = { key: "blank", offers: [] };

/** Reads ?service=<slug> and ?estimate=<offer,offer> (from the pricing estimator) after hydration. */
function readPrefill(search: string): Prefill {
  const params = new URLSearchParams(search);
  const service = params.get("service") ?? "";
  const offers = (params.get("estimate") ?? "")
    .split(",")
    .filter((id): id is OfferId => (OFFER_IDS as readonly string[]).includes(id))
    .slice(0, OFFER_IDS.length);
  if (!isServiceSlug(service) && offers.length === 0) return EMPTY;
  return { key: search, service: isServiceSlug(service) ? service : undefined, offers };
}

export default function Contact() {
  const { t } = useI18n();
  const { site } = useSite();
  const c = t.contact;
  // Query strings are applied after mount so the prerendered HTML and the first client render match.
  const [prefill, setPrefill] = useState<Prefill>(EMPTY);
  useEffect(() => setPrefill(readPrefill(window.location.search)), []);
  const prefillMessage = prefill.offers.length
    ? `${t.common.form.estimatePrefill} ${prefill.offers.map((offer) => t.common.offerNames[offer]).join(", ")}.\n\n`
    : "";
  const direct = [
    { icon: Mail, label: c.email, value: site.email, href: `mailto:${site.email}` },
    { icon: MessageCircle, label: c.whatsapp, value: site.phone, href: `https://wa.me/${site.whatsapp}`, external: true },
    { icon: Phone, label: c.phone, value: site.phone, href: `tel:${site.phone.replace(/\s/g, "")}` },
    { icon: Clock, label: c.hours, value: site.hours },
  ];

  return (
    <Layout>
      <PageHero eyebrow={c.eyebrow} title={c.title} subtitle={c.subtitle} />
      <section className="section-pad">
        <div className="container-w grid gap-12 lg:grid-cols-[1.5fr_1fr]">
          <div className="card reveal p-6 md:p-10">
            <h2 className="display-3 mb-8">{c.formTitle}</h2>
            <ContactForm key={prefill.key} defaultService={prefill.service} defaultMessage={prefillMessage} />
          </div>
          <aside className="space-y-8">
            <AvailabilityBadge />
            <div>
              <h2 className="text-lg font-semibold t-primary">{c.directTitle}</h2>
              <ul className="mt-5 space-y-4">
                {direct.map(({ icon: Icon, label, value, href, external }) => (
                  <li key={label} className="flex items-start gap-3">
                    <Icon className="mt-1 h-[18px] w-[18px] shrink-0 t-muted" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm t-muted">{label}</p>
                      {href ? (
                        <a href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="inline-flex min-h-11 items-center break-all font-medium t-primary hover:underline" dir="ltr">{value}</a>
                      ) : (
                        <p className="font-medium t-primary">{value}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rule-top pt-8">
              <h2 className="text-lg font-semibold t-primary">{c.nextTitle}</h2>
              <ol className="mt-4 space-y-3">
                {c.next.map((step, index) => (
                  <li key={step} className="flex gap-3 text-[0.95rem] t-secondary">
                    <span className="step-dot !h-6 !w-6 !text-xs">{index + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              <p className="mt-5 border-t border-[var(--line)] pt-4 text-sm t-secondary">{c.ndaNote}</p>
            </div>
          </aside>
        </div>
      </section>
    </Layout>
  );
}
