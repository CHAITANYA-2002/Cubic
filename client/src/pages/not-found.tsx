import { Link } from "wouter";
import { Headline } from "@/components/site/blocks";
import { Layout } from "@/components/site/Layout";
import { useI18n } from "@/i18n";

// Under the locale base "/de", href "/" renders as "/de/", which Cloudflare Pages 308-redirects to
// "/de" (prerendered as de.html). "~" makes the path absolute so the link points at "/de" directly.
const homeHref = (base: string) => `~${base || "/"}`;

export default function NotFound() {
  const { t, base } = useI18n();
  return (
    <Layout>
      <section><div className="container-w flex min-h-[70vh] flex-col items-start justify-center section-pad">
        <p className="label rise mb-4">404</p>
        <h1 className="display-1"><Headline text={t.common.notFound.title} animate /></h1>
        <p className="lead mt-4">{t.common.notFound.text}</p>
        <Link href={homeHref(base)} className="btn btn-primary btn-lg mt-8">{t.common.notFound.home}</Link>
      </div></section>
    </Layout>
  );
}
