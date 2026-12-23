import { memo, type ComponentType, type CSSProperties } from "react";
import { Contract, Design, Growth, Support } from "./scenes";
import { Agent, Board, Dashboard, Website } from "./stations";

const DRAWINGS = { website: Website, agent: Agent, board: Board, dashboard: Dashboard, design: Design, support: Support, growth: Growth, contract: Contract } satisfies Record<string, ComponentType>;
export type ArtName = keyof typeof DRAWINGS;
/** The box every drawing fits in, in drawing units. */
export const ART_BOX = { left: -172, top: -172, width: 344, height: 284 } as const;

/** The copper fill shared by every drawing. Ids are per drawing, so one hidden copy never blanks another. */
export const Copper = ({ id }: { id: string }) => (
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="var(--iso-hot-1)" />
      <stop offset="1" stopColor="var(--iso-hot-2)" />
    </linearGradient>
  </defs>
);

/** One isometric line drawing. Decorative: the text beside it always says the same thing. */
export const IsoArt = memo(function IsoArt({ name, className = "" }: { name: ArtName; className?: string }) {
  const Drawing = DRAWINGS[name];
  const id = `copper-${name}`;
  return (
    <svg viewBox={`${ART_BOX.left} ${ART_BOX.top} ${ART_BOX.width} ${ART_BOX.height}`} className={`iso ${className}`} style={{ "--iso-hot": `url(#${id})` } as CSSProperties} aria-hidden="true" focusable="false">
      <Copper id={id} />
      <Drawing />
    </svg>
  );
});
