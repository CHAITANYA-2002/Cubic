import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { arcPoint, arcStep, flowAt, presence, progressFor } from "@/components/home/camera";
import { scrollToProgress, usePinned } from "@/components/home/usePinned";
import { useI18n } from "@/i18n";
import { Headline } from "./blocks";

export type ArcStep = { title: string; text: string; tag?: string };

const pad = (value: number) => String(value).padStart(2, "0");

/** The moving parts of one step, found once per layout. */
type Part = { item: HTMLElement; card: HTMLElement; glow: HTMLElement; title: HTMLElement; text: HTMLElement; drop: number };

function partsOf(list: HTMLElement): Part[] {
  return Array.from(list.children).map((node) => {
    const item = node as HTMLElement;
    const pick = (selector: string) => item.querySelector<HTMLElement>(selector)!;
    const text = pick("p");
    return { item, card: pick(".arc-card"), glow: pick(".arc-glow"), title: pick("h3"), text, drop: text.offsetHeight / 2 };
  });
}

/**
 * Steps set along a large arc that turns as the page scrolls; the current one opens into a card.
 * Without JavaScript or with reduced motion it is a plain numbered list.
 */
export function StepArc({ eyebrow, title, subtitle, steps, icons, action, light = false }: {
  eyebrow?: string; title: string; subtitle?: string; steps: readonly ArcStep[]; icons: readonly LucideIcon[]; action?: ReactNode; light?: boolean;
}) {
  const { dir } = useI18n();
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const shape = useRef({ radius: 400, step: 0.35, reach: 400, parts: [] as Part[] });
  const [active, setActive] = useState(0);

  usePinned(root, (progress, resized) => {
    if (!list.current || !ring.current) return;
    if (resized) {
      const radius = ring.current.offsetWidth / 2;
      const parts = partsOf(list.current);
      // A neighbour keeps clear of the tallest open card by half its height, half a dot and some air.
      const tallest = Math.max(...parts.map((part) => part.item.offsetHeight));
      shape.current = { radius, step: arcStep(tallest / 2 + 48, radius), reach: list.current.parentElement!.offsetHeight / 2, parts };
    }
    const { radius, step, reach, parts } = shape.current;
    const position = flowAt(progress, steps.length);
    parts.forEach(({ item, card, glow, title: heading, text, drop }, index) => {
      const { x, y, opacity } = arcPoint(index, position, radius, step, reach);
      // Transform and opacity only: the card's size never changes, so nothing is laid out while it moves.
      const open = presence(index, position, 0.62);
      item.style.transform = `translate3d(${((dir === "rtl" ? -1 : 1) * x).toFixed(2)}px, ${y.toFixed(2)}px, 0) translateY(-50%)`;
      item.style.opacity = opacity.toFixed(3);
      card.style.opacity = open.toFixed(3);
      card.style.transform = `scale(${(0.94 + 0.06 * open).toFixed(4)})`;
      glow.style.opacity = open.toFixed(3);
      text.style.opacity = (open * open).toFixed(3);
      heading.style.transform = `translateY(${((1 - open) * drop).toFixed(2)}px)`;
    });
    setActive(Math.round(position));
  });

  const goTo = (index: number) => {
    if (root.current?.classList.contains("is-live")) scrollToProgress(root.current, progressFor(index, steps.length));
  };

  return (
    <section ref={root} className={light ? "arc theme-light" : "arc"} style={{ "--steps": steps.length } as CSSProperties}>
      <div className="arc-pin">
        <div className="container-w arc-grid">
          <div className="arc-copy">
            {eyebrow && <p className="label mb-3">{eyebrow}</p>}
            <h2 className="display-2"><Headline text={title} /></h2>
            {subtitle && <p className="arc-lead mt-5 leading-relaxed t-secondary">{subtitle}</p>}
            {action && <div className="mt-8">{action}</div>}
          </div>
          <div className="arc-stage">
            <div ref={ring} className="arc-ring" aria-hidden="true" />
            <ol ref={list} className="arc-steps">
              {steps.map((step, index) => {
                const Icon = icons[index % icons.length];
                return (
                  <li key={step.title} className={`arc-step ${index === active ? "is-active" : ""}`}>
                    <i className="arc-card" aria-hidden="true" />
                    <span className="arc-dot" aria-hidden="true"><i className="arc-glow" /><Icon className="h-5 w-5" strokeWidth={1.75} /></span>
                    <div className="arc-body">
                      <h3 className="font-semibold tracking-tight t-primary">
                        {step.title}{step.tag && <span className="arc-tag">{step.tag}</span>}
                      </h3>
                      <p className="t-secondary">{step.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="arc-index" aria-hidden="true">
            {steps.map((step, index) => (
              <button key={step.title} type="button" tabIndex={-1} onClick={() => goTo(index)} className={index === active ? "is-active" : ""}>{pad(index + 1)}</button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
