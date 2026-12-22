import { renderToString } from "react-dom/server";
import App from "./App";
import { loadDict, type Locale } from "./i18n";
import { metaFor } from "./seo/meta";
import { headHtml } from "./seo/head";
import { LOCALE_META, localizedPath } from "./i18n/config";

/** Render one public page to HTML for the prerenderer (script/prerender.ts). */
export async function render(path: string, locale: Locale) {
  const dict = await loadDict(locale);
  const html = renderToString(<App locale={locale} dict={dict} ssrPath={localizedPath(path, locale)} />);
  // No hero image preload: the home screenshot sits inside the laptop, which stays shut and dark
  // for the first seconds, so it is never the largest paint and a high-priority fetch only delays
  // the text and fonts that are.
  const head = headHtml(metaFor(path, locale, dict));
  return { html, head, lang: locale, dir: LOCALE_META[locale].dir };
}

export { PUBLIC_PATHS, SITE_URL } from "./seo/meta";
export { LOCALES } from "./i18n/config";
