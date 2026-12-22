import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Check } from "lucide-react";
import { priceIn, type OfferId } from "@shared/site";
import { useI18n } from "@/i18n";
import { formatMoney, useSite } from "@/lib/site";

/**
 * Lets a visitor tick the parts of a project and see the sum of our starting prices, split into
 * one-time and monthly. Prices come from the admin-managed site settings (/api/site), so the
 * estimate always matches the rate card above it.
 */
export function Estimator({ offers }: { offers: readonly OfferId[] }) {
  const { t } = useI18n();
  const { site, currency } = useSite();
  const e = t.pricing.estimator;
  const [picked, setPicked] = useState<ReadonlySet<OfferId>>(() => new Set<OfferId>());

  const toggle = (offer: OfferId) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(offer)) next.delete(offer);
      else next.add(offer);
      return next;
    });

  const totals = useMemo(() => {
    return Array.from(picked).reduce(
      (sum, offer) => {
        const price = site.prices[offer];
        const amount = priceIn(price, currency, site.fx);
        return price.monthly ? { ...sum, monthly: sum.monthly + amount } : { ...sum, oneTime: sum.oneTime + amount };
      },
      { oneTime: 0, monthly: 0 },
    );
  }, [picked, site, currency]);

  const hasOneTime = totals.oneTime > 0;
  const hasMonthly = totals.monthly > 0;
  const from = <span className="text-base font-normal t-muted">{t.common.price.from} </span>;

  return (
    <div className="estimator reveal">
      <div>
        <p className="label mb-3">{e.eyebrow}</p>
        <h2 className="display-3">{e.title}</h2>
        <p className="mt-3 max-w-xl leading-relaxed t-secondary">{e.text}</p>
        <fieldset className="mt-7">
          <legend className="sr-only">{e.legend}</legend>
          <div className="flex flex-wrap gap-2.5">
            {offers.map((offer) => {
              const on = picked.has(offer);
              return (
                <button
                  key={offer}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(offer)}
                  className="estimator-chip"
                >
                  <span className="estimator-tick" aria-hidden="true">{on && <Check className="h-3.5 w-3.5" />}</span>
                  {t.common.offerNames[offer]}
                  {site.prices[offer].monthly && <span className="t-muted">{t.common.price.perMonth}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
      <div className="estimator-total" aria-live="polite">
        {hasOneTime || hasMonthly ? (
          <dl className="space-y-5">
            {hasOneTime && (
              <div>
                <dt className="text-sm t-muted">{e.oneTime}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight t-primary md:text-3xl">{from}<bdi dir="ltr">{formatMoney(totals.oneTime, currency)}</bdi></dd>
              </div>
            )}
            {hasMonthly && (
              <div>
                <dt className="text-sm t-muted">{e.monthly}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight t-primary md:text-3xl">
                  {from}<bdi dir="ltr">{formatMoney(totals.monthly, currency)}</bdi> <span className="text-base font-normal t-muted">{t.common.price.perMonth}</span>
                </dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="t-secondary">{e.empty}</p>
        )}
        <p className="mt-5 text-sm t-muted">{t.common.price.estimateNote} {t.common.price.vatNote}</p>
        <Link href={picked.size ? `/contact?estimate=${Array.from(picked).join(",")}` : "/contact"} className="btn btn-primary btn-lg mt-6 w-full sm:w-auto">{t.common.cta.getQuote}</Link>
      </div>
    </div>
  );
}
