import { surface, type Plane, type Solid, type Vec } from "./iso";

/** `hot` parts carry the copper gradient; everything else is ink line on a plain face. */
export type Tone = "plain" | "hot";

/** Several strokes of one kind, merged into a single path to keep the markup small. */
export const Lines = ({ d, kind = "line" }: { d: string[]; kind?: "line" | "faint" | "dash" | "ink" | "on-hot" }) => (
  <path className={`iso-${kind}`} d={d.join("")} />
);

export const Fill = ({ d, tone = "plain" }: { d: string[]; tone?: Tone | "ink" | "soft" }) => (
  <path className={`iso-fill-${tone}`} d={d.join("")} />
);

function Body({ solid, tone }: { solid: Solid; tone: Tone }) {
  return (
    <>
      <path className={`iso-side iso-side-${tone}`} d={solid.body} />
      <path className={`iso-face iso-face-${tone}`} d={solid.face} />
      {solid.crease && <path className={tone === "hot" ? "iso-on-hot" : "iso-line"} d={solid.crease} />}
    </>
  );
}

/** A box, card or upright panel. `at` is the top-left corner of its visible front. */
export function Block({ plane = "top", at, size, depth, r = 0, tone = "plain" }: {
  plane?: Plane; at: Vec; size: readonly [number, number]; depth: number; r?: number; tone?: Tone;
}) {
  return <Body solid={surface(plane, at).solid(size[0], size[1], depth, r)} tone={tone} />;
}

/** A disc lying flat, `at` its centre on top. */
export const Disc = ({ at, r, depth, tone = "plain" }: { at: Vec; r: number; depth: number; tone?: Tone }) => (
  <Body solid={surface("top", at).disc(r, depth)} tone={tone} />
);

export const BASE = 90;

/** The tray every drawing stands on: 180 units square, centred on the origin, top at z = 0. */
export function Tray() {
  const floor = surface("top", [-BASE, -BASE, 0]);
  return (
    <>
      <Block at={[-BASE, -BASE, 0]} size={[BASE * 2, BASE * 2]} depth={14} r={18} />
      <Lines kind="faint" d={[floor.rect(8, 8, BASE * 2 - 16, BASE * 2 - 16, 12)]} />
    </>
  );
}
