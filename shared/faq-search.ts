// Pure, dependency-free FAQ search used by the /faq page. Works across the site's five languages:
// Latin accents are folded, Arabic short vowels and hamza seats are ignored, and Devanagari vowel
// signs are kept (dropping them would make different Hindi words collide).

export type FaqEntry = { readonly q: string; readonly a: string };

/** A labelled group of questions: an FAQ category, or one service's FAQs. */
export type FaqSource = {
  readonly id: string;
  readonly title: string;
  readonly href?: string;
  readonly items: readonly FaqEntry[];
};

type IndexedEntry = { readonly entry: FaqEntry; readonly haystack: string };
type IndexedSource = { readonly source: FaqSource; readonly entries: readonly IndexedEntry[] };
export type FaqIndex = readonly IndexedSource[];

export type FaqResultGroup = Omit<FaqSource, "items"> & { readonly items: readonly FaqEntry[] };

const LATIN_MARKS = /[\u0300-\u036f]/g;
// Arabic harakat, shadda, sukun, hamza marks (after NFD), superscript alef and tatweel.
const ARABIC_MARKS = /[\u064b-\u065f\u0670\u0640]/g;
const ARABIC_ALEF_WASLA = /\u0671/g;
const DEVANAGARI_NUKTA = /\u093c/g;
// Punctuation becomes a word break, so "terms?" finds "terms" and "Code-Eigentum" finds "Code … Eigentum".
// Built with new RegExp because the tsconfig target predates the u flag in literals.
const PUNCTUATION = new RegExp("\\p{P}", "gu");
const SPACES = /\s+/g;

/** Normalises text for comparison: lower-case, accent-free, Arabic marks and punctuation removed, spaces collapsed. */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(LATIN_MARKS, "")
    .replace(ARABIC_MARKS, "")
    .replace(ARABIC_ALEF_WASLA, "\u0627")
    .replace(DEVANAGARI_NUKTA, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(PUNCTUATION, " ")
    .replace(SPACES, " ")
    .trim();
}

/** Folds every question and answer once, so each keystroke only does substring checks. */
export function buildFaqIndex(sources: readonly FaqSource[]): FaqIndex {
  return sources.map((source) => ({
    source,
    entries: source.items.map((entry) => ({ entry, haystack: foldText(`${entry.q} ${entry.a}`) })),
  }));
}

const queryTerms = (query: string): string[] => {
  const folded = foldText(query);
  return folded ? folded.split(" ") : [];
};

/** Groups of matching questions, in source order. Every word of the query must appear. Empty query → []. */
export function searchFaqIndex(index: FaqIndex, query: string): FaqResultGroup[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  return index
    .map(({ source, entries }) => ({
      id: source.id,
      title: source.title,
      ...(source.href ? { href: source.href } : {}),
      items: entries.filter(({ haystack }) => terms.every((term) => haystack.includes(term))).map(({ entry }) => entry),
    }))
    .filter((group) => group.items.length > 0);
}

/** Total questions across result groups. */
export const countResults = (groups: readonly FaqResultGroup[]): number =>
  groups.reduce((total, group) => total + group.items.length, 0);

/** Fills the `{count}` placeholder of a translated string. */
export const fillCount = (template: string, count: string): string => template.replace("{count}", count);
