import { useEffect, useRef, type RefObject } from "react";

/** How long the scene takes to catch up with the scroll, in milliseconds. Turns wheel notches into one glide. */
const CATCH_UP = 150;
const SETTLED = 0.00015;

/**
 * Runs `draw` with the scroll progress (0 → 1) of a tall section whose content is pinned. The progress
 * glides after the scroll instead of jumping with it. Adds `is-live` once running and `is-seen` while on
 * screen. With reduced motion it does nothing, and the section stays in its plain, unpinned layout.
 */
export function usePinned(root: RefObject<HTMLElement | null>, draw: (progress: number, resized: boolean) => void) {
  const latest = useRef(draw);
  latest.current = draw;

  useEffect(() => {
    const section = root.current;
    if (!section || !document.documentElement.classList.contains("motion-ok")) return;
    let frame = 0;
    let resized = true;
    let wasSeen = false;
    let current = 0;
    let before = 0;
    // Sizes are read only when the page changes size, so scrolling never forces a layout.
    let size = { top: 0, travel: 1, view: 0 };
    const paint = (now: number) => {
      frame = 0;
      const passed = window.scrollY - size.top;
      const seen = passed > -size.view && passed < size.travel + size.view;
      if (seen !== wasSeen) section.classList.toggle("is-seen", seen);
      if (!seen && !resized) {
        wasSeen = seen;
        return;
      }
      const target = Math.min(1, Math.max(0, passed / size.travel));
      const elapsed = Math.min(50, before ? now - before : 16);
      // Arriving on screen starts from where the scroll is; after that the scene glides.
      current = resized || !wasSeen ? target : current + (target - current) * (1 - Math.exp(-elapsed / CATCH_UP));
      if (Math.abs(target - current) < SETTLED) current = target;
      latest.current(current, resized);
      resized = false;
      wasSeen = seen;
      before = current === target ? 0 : now;
      if (current !== target) schedule();
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(paint);
    };
    const measure = () => {
      const box = section.getBoundingClientRect();
      const view = window.innerHeight;
      const next = { top: box.top + window.scrollY, travel: Math.max(1, box.height - view), view };
      // Content growing elsewhere on the page reports a resize too; only a real change redraws from scratch.
      if (!resized && Math.abs(next.top - size.top) < 1 && next.travel === size.travel && next.view === size.view) return;
      size = next;
      resized = true;
      schedule();
    };
    section.classList.add("is-live");
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(section);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      window.cancelAnimationFrame(frame);
    };
  }, [root]);
}

/** Scrolls a pinned section to a given progress. */
export function scrollToProgress(section: HTMLElement, progress: number) {
  const top = section.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: top + progress * (section.offsetHeight - window.innerHeight), behavior: "smooth" });
}
