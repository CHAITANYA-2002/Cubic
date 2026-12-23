import { memo, type CSSProperties } from "react";
import { project, surface, type Vec } from "./iso";
import { ART_BOX, Copper, IsoArt, type ArtName } from "./IsoArt";
import { Block, Lines } from "./parts";
import { Database } from "./stations";

/** Half the distance between neighbouring stations, in drawing units. */
const REACH = 250;
export const MAP = { left: -600, top: -430, width: 1200, height: 794 } as const;

/** The four parts of a system, clockwise from the back: the order an enquiry travels. */
const STATIONS: Array<{ name: ArtName; at: Vec }> = [
  { name: "website", at: [-REACH, -REACH, 0] },
  { name: "agent", at: [REACH, -REACH, 0] },
  { name: "board", at: [REACH, REACH, 0] },
  { name: "dashboard", at: [-REACH, REACH, 0] },
];
export const STATION_POINTS = STATIONS.map(({ at }) => project(at));
/** Front station last, so nothing behind is drawn over it. */
const DRAW_ORDER = [0, 1, 3, 2];

const BELT = { from: -154, length: 308, width: 24, top: -4 };
/** One belt per side of the square, with the direction things move along it. */
const BELTS = [
  { along: "x", at: -REACH, start: [BELT.from, -REACH], end: [-BELT.from, -REACH] },
  { along: "y", at: REACH, start: [REACH, BELT.from], end: [REACH, -BELT.from] },
  { along: "x", at: REACH, start: [-BELT.from, REACH], end: [BELT.from, REACH] },
  { along: "y", at: -REACH, start: [-REACH, -BELT.from], end: [-REACH, BELT.from] },
] as const;
/** Boxes on each belt at once: enough that the stream never breaks. */
const PER_BELT = [0, 1, 2];

function Belt({ index }: { index: number }) {
  const { along, at } = BELTS[index];
  const half = BELT.width / 2;
  const corner: Vec = along === "x" ? [BELT.from, at - half, BELT.top] : [at - half, BELT.from, BELT.top];
  const bed = surface("top", corner);
  const rungs = Array.from({ length: 23 }, (_, rung) => 22 + rung * 12);
  return (
    <>
      <Block at={corner} size={along === "x" ? [BELT.length, BELT.width] : [BELT.width, BELT.length]} depth={10} r={half} />
      <Lines kind="faint" d={rungs.map((u) => (along === "x" ? bed.line([u, 5], [u, BELT.width - 5]) : bed.line([5, u], [BELT.width - 5, u])))} />
    </>
  );
}

const floor = surface("top", [0, 0, -14]);
const CABLES = [[[0, -46], [0, -233]], [[46, 0], [233, 0]], [[0, 46], [0, 233]], [[-46, 0], [-233, 0]]] as const;

/** Places a drawing whose own box starts at `box` on the map, in percent, so it scales with it. */
const placed = ([x, y]: readonly [number, number], box: { left: number; top: number; width: number }): CSSProperties => ({
  left: `${(((x + box.left - MAP.left) / MAP.width) * 100).toFixed(3)}%`,
  top: `${(((y + box.top - MAP.top) / MAP.height) * 100).toFixed(3)}%`,
  width: `${((box.width / MAP.width) * 100).toFixed(3)}%`,
});

const PARCEL = 17;
const PARCEL_BOX = { left: -20, top: -24, width: 40 } as const;
const parcel = surface("top", [-PARCEL / 2, -PARCEL / 2, PARCEL * 0.8]).solid(PARCEL, PARCEL, PARCEL * 0.8, 2);

/** The move from one map point to another, as a share of the moving drawing's own size. */
const travel = (from: readonly [number, number], to: readonly [number, number], size: number) => ({
  "--dx": `${(((to[0] - from[0]) / size) * 100).toFixed(1)}%`,
  "--dy": `${(((to[1] - from[1]) / size) * 100).toFixed(1)}%`,
});

/** A steady stream of enquiries round the belts, and data pulsing out of the database. */
function Stream() {
  return (
    <>
      {CABLES.map(([start, end], index) => {
        const from = project([start[0], start[1], -14]);
        const to = project([end[0], end[1], -14]);
        return <i key={index} className="pulse" style={{ ...placed(from, { left: -3, top: -3, width: 6 }), ...travel(from, to, 6), "--delay": index } as CSSProperties} />;
      })}
      {BELTS.flatMap(({ start, end }, belt) => PER_BELT.map((slot) => {
        const from = project([start[0], start[1], BELT.top]);
        const to = project([end[0], end[1], BELT.top]);
        const style = { ...placed(from, PARCEL_BOX), ...travel(from, to, PARCEL_BOX.width), "--slot": slot } as CSSProperties;
        return (
          <svg key={`${belt}-${slot}`} className={`iso parcel ${slot === 1 ? "is-extra" : ""}`} viewBox="-20 -24 40 40" style={style} aria-hidden="true" focusable="false">
            <path className="iso-side iso-side-hot" d={parcel.body} />
            <path className="iso-face parcel-top" d={parcel.face} />
            <path className="iso-on-hot" d={parcel.crease} />
          </svg>
        );
      }))}
    </>
  );
}

/**
 * Four stations joined by belts, all fed by one database. Every station is its own layer, so a scene can
 * fade one without redrawing the others.
 */
export const SystemMap = memo(function SystemMap() {
  return (
    <div className="system-map" aria-hidden="true" dir="ltr">
      <svg viewBox={`${MAP.left} ${MAP.top} ${MAP.width} ${MAP.height}`} className="iso map-ground" style={{ "--iso-hot": "url(#copper-map)" } as CSSProperties} focusable="false">
        <Copper id="copper-map" />
        {BELTS.map((_, index) => <Belt key={index} index={index} />)}
        <Lines kind="dash" d={CABLES.map(([from, to]) => floor.line(from, to))} />
        <g transform="translate(0 14)"><Database /></g>
      </svg>
      {/* Under the stations, so boxes slide in behind a tray instead of over it. */}
      <Stream />
      {DRAW_ORDER.map((index) => (
        <div key={index} className="map-station" data-station={index} style={placed(STATION_POINTS[index], ART_BOX)}><IsoArt name={STATIONS[index].name} /></div>
      ))}
    </div>
  );
});
