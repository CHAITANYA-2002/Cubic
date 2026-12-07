import { Fragment, type ReactNode } from "react";
import { Link } from "wouter";
import type { OfferId } from "@shared/site";
import type { Block, Section } from "@/data/insights";
import { useI18n } from "@/i18n";
import { useOfferPrice } from "@/lib/site";

const MARK = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g;

/** Renders the two inline marks articles use: [label](href) and **bold**. Everything else is text. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(MARK).filter(Boolean);
  return (
    <>
      {parts.map((part, index) => {
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const [, label, href] = link;
          return href.startsWith("/")
            ? <Link key={index} href={href} className="article-link">{label}</Link>
            : <a key={index} href={href} target="_blank" rel="noopener noreferrer" className="article-link">{label}</a>;
        }
        const bold = part.match(/^\*\*([^*]+)\*\*$/);
        if (bold) return <strong key={index} className="font-semibold t-primary">{bold[1]}</strong>;
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

function PriceRow({ offer }: { offer: OfferId }) {
  const { t } = useI18n();
  const price = useOfferPrice(offer);
  return (
    <tr className="border-b border-[var(--line)] last:border-0">
      <th scope="row" className="py-3 pe-4 text-start font-medium t-primary">{t.common.offerNames[offer]}</th>
      <td className="py-3 text-end t-secondary" dir="ltr">
        {price.label}
        {price.monthly && <span className="text-[0.85em]"> {t.common.price.perMonth}</span>}
      </td>
    </tr>
  );
}

function BlockView({ block }: { block: Block }): ReactNode {
  switch (block.type) {
    case "p":
      return <p className="article-p"><Inline text={block.text} /></p>;
    case "h3":
      return <h3 className="mt-8 text-lg font-semibold t-primary">{block.text}</h3>;
    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag className={`article-list ${block.ordered ? "list-decimal" : "list-disc"}`}>
          {block.items.map((item) => <li key={item}><Inline text={item} /></li>)}
        </ListTag>
      );
    }
    case "prices":
      return (
        <div className="my-6 overflow-x-auto rounded-xl border border-[var(--line)] px-5">
          <table className="w-full text-sm">
            <tbody>{block.offers.map((offer) => <PriceRow key={offer} offer={offer} />)}</tbody>
          </table>
        </div>
      );
    case "figure":
      return (
        <figure className="article-figure">
          <img src={block.src} alt={block.alt} loading="lazy" decoding="async" />
          {block.caption && <figcaption><Inline text={block.caption} /></figcaption>}
        </figure>
      );
    case "quote":
      return <blockquote className="article-quote"><Inline text={block.text} /></blockquote>;
    case "note":
      return <p className="my-6 rounded-xl border border-[var(--line)] bg-[var(--bg-subtle)] p-5 text-sm leading-relaxed t-secondary"><Inline text={block.text} /></p>;
  }
}

export const sectionId = (heading: string) =>
  heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export function ArticleSections({ sections }: { sections: Section[] }) {
  return (
    <>
      {sections.map((section) => (
        <section key={section.heading} id={sectionId(section.heading)} className="scroll-mt-24">
          <h2 className="article-h2">{section.heading}</h2>
          {section.blocks.map((block, index) => <BlockView key={index} block={block} />)}
        </section>
      ))}
    </>
  );
}
