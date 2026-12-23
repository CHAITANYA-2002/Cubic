const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Eases in and out with no jolt at either end. */
export const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

/** How much slower the scene moves at a stop: 0 never slows, 1 stands still. It lingers but never freezes. */
const LINGER = 0.62;

/** Scroll progress (0 → 1) as a position along `count` stops: one unbroken move that lingers at each stop. */
export function flowAt(progress: number, count: number): number {
  const raw = clamp(progress) * (count - 1);
  return raw - (LINGER * Math.sin(2 * Math.PI * raw)) / (2 * Math.PI);
}

/** The scroll progress at which stop `index` is centred. */
export const progressFor = (index: number, count: number) => index / (count - 1);

/** What the camera looks at, in drawing units, and how close it is. */
export type View = { x: number; y: number; zoom: number };

/** Catmull-Rom: a curve through the points, so the camera turns at each one instead of stopping dead. */
const curve = (before: number, a: number, b: number, after: number, t: number) =>
  a + 0.5 * t * (b - before + t * (2 * before - 5 * a + 4 * b - after + t * (3 * (a - b) + after - before)));

/** The camera at a position between views, pulling back slightly on the way from one close-up to the next. */
export function viewAt(position: number, views: readonly View[]): View {
  const from = Math.min(Math.floor(position), views.length - 2);
  const t = position - from;
  const at = (index: number) => views[Math.min(views.length - 1, Math.max(0, index))];
  const [before, a, b, after] = [at(from - 1), at(from), at(from + 1), at(from + 2)];
  const pullBack = a.zoom === b.zoom ? 1 - 0.14 * Math.sin(Math.PI * t) ** 2 : 1;
  return {
    x: curve(before.x, a.x, b.x, after.x, t),
    y: curve(before.y, a.y, b.y, after.y, t),
    zoom: a.zoom * (b.zoom / a.zoom) ** smooth(t) * pullBack,
  };
}

/** 1 when `position` is on `index`, falling smoothly to 0 by `width` stops away. */
export const presence = (index: number, position: number, width: number) => smooth(1 - Math.abs(index - position) / width);

const MIN_STEP = (20 * Math.PI) / 180;
/** The angle between steps, in radians: more than the minimum when the open card needs the room. */
export const arcStep = (gap: number, radius: number) => Math.max(MIN_STEP, Math.asin(Math.min(0.6, gap / radius)));

/**
 * Where step `index` sits on the arc when `position` is in the middle: offsets from the arc's near edge.
 * Steps fade with distance and vanish before `reach`, half the height available.
 */
export function arcPoint(index: number, position: number, radius: number, step: number, reach: number) {
  const angle = (index - position) * step;
  const distance = Math.abs(index - position);
  const y = radius * Math.sin(angle);
  return {
    x: radius * (1 - Math.cos(angle)),
    y,
    opacity: clamp(1.15 - Math.max(0, distance - 0.6) * 0.5) * clamp((reach - Math.abs(y) - 24) / 60),
  };
}
