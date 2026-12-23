/**
 * Isometric line drawing: plain geometry in, SVG path strings out. No DOM, no library.
 * Ground axes: x runs right and down the screen, y runs left and down, z runs up.
 */
export type Point = readonly [number, number];
export type Vec = readonly [number, number, number];
/** The three faces a viewer sees: the top, the side facing down-left, the side facing down-right. */
export type Plane = "top" | "left" | "right";

const COS = Math.cos(Math.PI / 6);
/** Straight pieces per quarter turn: small curves need fewer, which keeps the markup light. */
const cornerSteps = (r: number) => (r < 4 ? 2 : r < 8 ? 3 : r < 12 ? 4 : 6);
const circleSteps = (r: number) => Math.round(Math.min(44, 10 + r * 1.1));

export const project = ([x, y, z]: Vec): Point => [(x - y) * COS, (x + y) / 2 - z];

const round = (value: number) => Math.round(value * 10) / 10;

/** Path string with relative steps. Each step is taken between rounded points, so errors never add up. */
export function toPath(points: readonly Point[], closed = true): string {
  const at = points.map(([x, y]): Point => [round(x), round(y)]);
  const steps = at.slice(1).map(([x, y], index) => `${round(x - at[index][0])} ${round(y - at[index][1])}`);
  return `M${at[0].join(" ")}l${steps.join(" ").replace(/ -/g, "-")}${closed ? "z" : ""}`;
}

/** Outline of a rectangle with rounded corners, clockwise from the top left. */
export function roundRect(u: number, v: number, w: number, h: number, r = 0): Point[] {
  const radius = Math.min(r, w / 2, h / 2);
  if (radius <= 0) return [[u, v], [u + w, v], [u + w, v + h], [u, v + h]];
  const corners: Array<[number, number, number]> = [
    [u + radius, v + radius, Math.PI],
    [u + w - radius, v + radius, 1.5 * Math.PI],
    [u + w - radius, v + h - radius, 0],
    [u + radius, v + h - radius, 0.5 * Math.PI],
  ];
  const count = cornerSteps(radius);
  return corners.flatMap(([cu, cv, start]) =>
    Array.from({ length: count + 1 }, (_, step): Point => {
      const angle = start + (step / count) * (Math.PI / 2);
      return [cu + radius * Math.cos(angle), cv + radius * Math.sin(angle)];
    }));
}

export const circle = (u: number, v: number, r: number): Point[] =>
  Array.from({ length: circleSteps(r) }, (_, step): Point => {
    const angle = (step / circleSteps(r)) * 2 * Math.PI;
    return [u + r * Math.cos(angle), v + r * Math.sin(angle)];
  });

/** Convex hull (monotone chain). The outline of an extruded convex shape is the hull of its two ends. */
export function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list: readonly Point[]) =>
    list.reduce<Point[]>((kept, point) => {
      let next = kept;
      while (next.length >= 2 && cross(next[next.length - 2], next[next.length - 1], point) <= 0) next = next.slice(0, -1);
      return [...next, point];
    }, []);
  return [...chain(sorted).slice(0, -1), ...chain([...sorted].reverse()).slice(0, -1)];
}

export type Solid = { body: string; face: string; crease: string };

/**
 * A flat drawing surface. `at` is its top-left corner as the viewer sees it; `u` runs along it to the
 * right, `v` runs down it (or towards the viewer on "top"), `n` lifts off it.
 */
export function surface(plane: Plane, at: Vec) {
  const [x, y, z] = at;
  const place = (u: number, v: number, n = 0): Vec => {
    if (plane === "top") return [x + u, y + v, z + n];
    if (plane === "left") return [x + u, y + n, z - v];
    return [x + n, y - u, z - v];
  };
  const map = (points: readonly Point[], n = 0) => points.map(([u, v]) => project(place(u, v, n)));
  const extrude = (outline: readonly Point[], depth: number, crease: string): Solid => {
    const face = map(outline);
    return { body: toPath(hull([...face, ...map(outline, -depth)])), face: toPath(face), crease };
  };
  return {
    rect: (u: number, v: number, w: number, h: number, r = 0) => toPath(map(roundRect(u, v, w, h, r))),
    circle: (u: number, v: number, r: number) => toPath(map(circle(u, v, r))),
    line: (...points: Point[]) => toPath(map(points), false),
    shape: (...points: Point[]) => toPath(map(points)),
    /** A box or panel whose front is this surface and whose body goes `depth` behind it. */
    solid: (w: number, h: number, depth: number, r = 0): Solid => {
      const corner: Point = plane === "top" ? [w, h] : plane === "left" ? [w, 0] : [0, 0];
      const crease = r < 3 ? toPath([project(place(...corner)), project(place(...corner, -depth))], false) : "";
      return extrude(roundRect(0, 0, w, h, r), depth, crease);
    },
    disc: (r: number, depth: number): Solid => extrude(circle(0, 0, r), depth, ""),
  };
}
