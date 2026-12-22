import { describe, expect, it } from "vitest";
import { buildFaqIndex, countResults, fillCount, foldText, searchFaqIndex, type FaqSource } from "./faq-search";

const sources: FaqSource[] = [
  {
    id: "pricing",
    title: "Pricing",
    items: [
      { q: "What are the payment terms?", a: "Three milestones." },
      { q: "Prix et paiement", a: "Réponse détaillée sur les délais." },
    ],
  },
  {
    id: "hi",
    title: "कीमत",
    href: "/services/web-development#faq",
    items: [{ q: "प्रोजेक्ट की कीमत कितनी है?", a: "हर सेवा की प्रकाशित रेंज है।" }],
  },
  {
    id: "ar",
    title: "الأسعار",
    items: [{ q: "ما هي شروط الدفع؟", a: "نردّ خلال يوم عمل واحد. إجابات مفصّلة." }],
  },
];

const index = buildFaqIndex(sources);
const questions = (query: string) => searchFaqIndex(index, query).flatMap((group) => group.items.map((item) => item.q));

describe("foldText", () => {
  it("lower-cases and strips Latin accents", () => {
    expect(foldText("Réponse DÉTAILLÉE")).toBe("reponse detaillee");
    expect(foldText("Straße")).toBe("strasse");
  });

  it("strips Arabic short vowels and unifies alef forms", () => {
    expect(foldText("نردّ")).toBe("نرد");
    expect(foldText("إجابات")).toBe("اجابات");
  });

  it("keeps Hindi vowel signs so different words stay different", () => {
    expect(foldText("काम")).not.toBe(foldText("कम"));
  });
});

describe("searchFaqIndex", () => {
  it("returns nothing for an empty or blank query", () => {
    expect(searchFaqIndex(index, "")).toEqual([]);
    expect(searchFaqIndex(index, "   ")).toEqual([]);
  });

  it("is case-insensitive", () => {
    expect(questions("PAYMENT")).toEqual(["What are the payment terms?"]);
  });

  it("matches regardless of accents, in either direction", () => {
    expect(questions("delais")).toEqual(["Prix et paiement"]);
    expect(questions("détaillée")).toEqual(["Prix et paiement"]);
  });

  it("matches Hindi substrings", () => {
    expect(questions("कीमत")).toEqual(["प्रोजेक्ट की कीमत कितनी है?"]);
    expect(questions("प्रकाशित")).toEqual(["प्रोजेक्ट की कीमत कितनी है?"]);
  });

  it("matches Arabic substrings with or without diacritics", () => {
    expect(questions("الدفع")).toEqual(["ما هي شروط الدفع؟"]);
    expect(questions("نرد")).toEqual(["ما هي شروط الدفع؟"]);
    expect(questions("مفصلة")).toEqual(["ما هي شروط الدفع؟"]);
  });

  it("treats punctuation as a word break", () => {
    expect(questions("payment terms?")).toEqual(["What are the payment terms?"]);
    expect(questions("payment-milestones")).toEqual(["What are the payment terms?"]);
    expect(questions("الدفع؟")).toEqual(["ما هي شروط الدفع؟"]);
    expect(searchFaqIndex(index, "?!")).toEqual([]);
  });

  it("requires every word of the query to appear", () => {
    expect(questions("payment milestones")).toEqual(["What are the payment terms?"]);
    expect(questions("payment banana")).toEqual([]);
  });

  it("groups hits by source and keeps the source label and link", () => {
    const [group] = searchFaqIndex(index, "कीमत");
    expect(group).toMatchObject({ id: "hi", title: "कीमत", href: "/services/web-development#faq" });
  });

  it("does not mutate the sources", () => {
    const before = JSON.stringify(sources);
    searchFaqIndex(index, "payment");
    expect(JSON.stringify(sources)).toBe(before);
  });
});

describe("countResults", () => {
  it("counts questions across groups", () => {
    expect(countResults(searchFaqIndex(index, "a"))).toBe(2);
    expect(countResults([])).toBe(0);
  });
});

describe("fillCount", () => {
  it("replaces the count placeholder", () => {
    expect(fillCount("Matching answers: {count}", "3")).toBe("Matching answers: 3");
  });
});
