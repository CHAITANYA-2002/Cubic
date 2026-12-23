import { IsoArt } from "@/components/art/IsoArt";
import type { Article } from "@/data/insights";

/** An article's picture: its line drawing if it has one, otherwise its cover image. The parent sets the shape. */
export function ArticleCover({ article, eager = false, alt = "", className = "" }: { article: Article; eager?: boolean; alt?: string; className?: string }) {
  if (article.art) return <div className={`journal-cover theme-light art-panel ${className}`}><IsoArt name={article.art} /></div>;
  return (
    <div className={`journal-cover ${className}`}>
      <img src={article.cover.src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" {...(eager ? { fetchpriority: "high" } : {})} />
    </div>
  );
}
