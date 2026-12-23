import { useRef, useState } from "react";
import { MAP, STATION_POINTS, SystemMap } from "@/components/art/SystemMap";
import { Headline, MoreLink } from "@/components/site/blocks";
import type { ServiceSlug } from "@/data/services";
import { useI18n } from "@/i18n";
import { flowAt, presence, progressFor, smooth, viewAt, type View } from "./camera";
import { scrollToProgress, usePinned } from "./usePinned";

/** The service that builds each station. */
const STATION_SERVICE: ServiceSlug[] = ["web-development", "ai-solutions", "web-applications", "web-applications"];
const STOPS = STATION_POINTS.length + 2;
const LAST = STOPS - 1;
/** Drawings stand taller than their tray, so the camera aims a little above its centre. */
const AIM = 34;
/** How faint the rest of the drawing gets while one station is in focus. */
const DIM = 0.22;
/** Air between the headline and the wide shot, and below it, in pixels. */
const AIR = 36;

/** Writes only what changed: a style the browser never sees again costs nothing. */
const fade = (node: HTMLElement | SVGElement, opacity: number) => {
  const next = opacity.toFixed(3);
  if (node.style.opacity !== next) node.style.opacity = next;
};
const show = (node: Element | null | undefined, opacity: number, shift: number) => {
  if (!(node instanceof HTMLElement)) return;
  const wasHidden = Number(node.style.opacity || 1) === 0;
  fade(node, opacity);
  if (opacity > 0 || !wasHidden) node.style.translate = `0 ${shift.toFixed(1)}px`;
};

/**
 * A working system drawn as one machine: the camera starts wide, glides past each part as the page scrolls,
 * then pulls back. Without JavaScript or with reduced motion it is a still drawing above four cards.
 */
export function SystemScene() {
  const { t, dir } = useI18n();
  const copy = t.home.system;
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLOListElement>(null);
  const size = useRef({ width: 0, height: 0, full: 1, head: 0 });
  const [stop, setStop] = useState(0);

  usePinned(root, (progress, resized) => {
    const [stageNode, cameraNode, headNode, cardList] = [stage.current, camera.current, head.current, cards.current];
    if (!stageNode || !cameraNode || !headNode || !cardList) return;
    if (resized) {
      size.current = {
        width: stageNode.offsetWidth, height: stageNode.offsetHeight,
        full: cameraNode.offsetWidth, head: headNode.offsetTop + headNode.offsetHeight,
      };
    }
    const { width, height, full, head: headEnd } = size.current;
    const wide = width >= 1024;
    // Wide shot: the whole drawing fits between the headline and the bottom edge.
    const room = height - headEnd - AIR * 2;
    const overview = Math.min(width * (wide ? 0.8 : 1), room * (MAP.width / MAP.height), full) / full;
    const centre: View = { x: MAP.left + MAP.width / 2, y: MAP.top + MAP.height / 2, zoom: overview };
    const views = [centre, ...STATION_POINTS.map(([x, y]) => ({ x, y: y - AIM, zoom: 1 })), centre];
    const position = flowAt(progress, STOPS);
    const view = viewAt(position, views);
    // How far the camera is from the wide shot decides where on the stage the subject sits.
    const close = smooth(Math.min(1, position, LAST - position));
    const side = dir === "rtl" ? 0.68 : 0.32;
    const targetX = width * (0.5 + ((wide ? side : 0.5) - 0.5) * close);
    const targetY = (headEnd + AIR + room / 2) * (1 - close) + height * (wide ? 0.54 : 0.36) * close;
    const unit = (full / MAP.width) * view.zoom;
    const x = targetX - (view.x - MAP.left) * unit;
    const y = targetY - (view.y - MAP.top) * unit;
    cameraNode.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${view.zoom.toFixed(5)})`;

    // Everything below is opacity and position only, tied to the same position, so it all moves as one.
    const dim = 1 - (1 - DIM) * close;
    cameraNode.querySelectorAll<HTMLElement>(".map-station").forEach((node) => {
      fade(node, Math.max(dim, presence(Number(node.dataset.station) + 1, position, 1.3)));
    });
    const ground = cameraNode.querySelector<SVGElement>(".map-ground");
    if (ground) fade(ground, 1 - 0.3 * close);
    Array.from(cardList.children).forEach((card, index) => show(card, presence(index + 1, position, 0.46), (index + 1 - position) * 90));
    show(headNode.firstElementChild, presence(0, position, 0.5), -position * 60);
    show(headNode.lastElementChild, presence(LAST, position, 0.5), (LAST - position) * 60);
    setStop(Math.round(position));
  });

  // Tabbing to a link in a card that is not on show brings its station into view.
  const visit = (index: number) => {
    if (root.current?.classList.contains("is-live") && stop !== index) scrollToProgress(root.current, progressFor(index, STOPS));
  };

  return (
    <section ref={root} className="system theme-light" aria-labelledby="system-title">
      <div className="system-pin aurora">
        <div ref={head} className="system-head container-w">
          <div className={stop === 0 ? "is-active" : ""}>
            <p className="label mb-3">{copy.eyebrow}</p>
            <h2 id="system-title" className="display-2"><Headline text={copy.title} /></h2>
            <p className="lead mx-auto mt-4">{copy.subtitle}</p>
          </div>
          <div className={`system-close ${stop === LAST ? "is-active" : ""}`}>
            <p className="display-2"><Headline text={copy.closing} /></p>
            <MoreLink href="/work" className="mt-3">{t.home.hero.secondary}</MoreLink>
          </div>
        </div>
        <div ref={stage} className="system-stage" dir="ltr">
          <div ref={camera} className="system-camera"><SystemMap /></div>
        </div>
        <ol ref={cards} className="system-cards container-w">
          {copy.steps.map((step, index) => (
            <li key={step.title} className={`system-card ${index + 1 === stop ? "is-active" : ""}`} onFocus={() => visit(index + 1)}>
              <p className="text-sm font-semibold t-muted">{index + 1} / {copy.steps.length}</p>
              <h3 className="display-3 mt-3">{step.title}</h3>
              <p className="system-card-text t-secondary">{step.text}</p>
              <MoreLink href={`/services/${STATION_SERVICE[index]}`} className="system-card-link">{t.common.serviceNames[STATION_SERVICE[index]]}</MoreLink>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
