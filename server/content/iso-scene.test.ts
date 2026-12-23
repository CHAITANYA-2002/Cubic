import { describe, expect, it } from "vitest";
import { hull, project, roundRect, surface, toPath } from "../../client/src/components/art/iso";
import { arcPoint, arcStep, flowAt, presence, progressFor, viewAt } from "../../client/src/components/home/camera";

describe("isometric drawing", () => {
  it("puts x to the right, y to the left and z up", () => {
    expect(project([10, 0, 0])[0]).toBeGreaterThan(0);
    expect(project([0, 10, 0])[0]).toBeLessThan(0);
    expect(project([0, 0, 10])).toEqual([0, -10]);
    expect(project([10, 10, 0])).toEqual([0, 10]);
  });

  it("writes relative paths that end where the points do", () => {
    const points = [[0.04, 0], [10.06, 0.33], [20.11, -7.77], [3.33, 4.44]] as const;
    const numbers = toPath(points, false).match(/-?[\d.]+/g)!.map(Number);
    const end = numbers.reduce(([x, y], value, index) => (index % 2 ? [x, y + value] : [x + value, y]), [0, 0]);
    expect(end[0]).toBeCloseTo(3.3, 5);
    expect(end[1]).toBeCloseTo(4.4, 5);
    expect(toPath(points)).toMatch(/z$/);
  });

  it("wraps a hull round every point and drops the inner ones", () => {
    const outline = hull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [2, 7]]);
    expect(outline).toHaveLength(4);
    expect(outline).not.toContainEqual([5, 5]);
  });

  it("keeps rounded corners inside their box", () => {
    for (const [u, v] of roundRect(0, 0, 40, 20, 50)) {
      expect(u).toBeGreaterThanOrEqual(-1e-9);
      expect(u).toBeLessThanOrEqual(40 + 1e-9);
      expect(v).toBeGreaterThanOrEqual(-1e-9);
      expect(v).toBeLessThanOrEqual(20 + 1e-9);
    }
  });

  it("draws the near edge only on square boxes", () => {
    expect(surface("top", [0, 0, 10]).solid(10, 10, 10).crease).not.toBe("");
    expect(surface("top", [0, 0, 10]).solid(10, 10, 10, 6).crease).toBe("");
  });
});

describe("scroll camera", () => {
  const views = [{ x: 0, y: 0, zoom: 0.5 }, { x: 100, y: -40, zoom: 1 }, { x: 60, y: 80, zoom: 1 }];

  it("flows through every stop without pausing or going back", () => {
    [0, 1, 2, 3].forEach((index) => expect(flowAt(progressFor(index, 4), 4)).toBeCloseTo(index, 6));
    const path = Array.from({ length: 301 }, (_, step) => flowAt(step / 300, 4));
    const moves = path.slice(1).map((value, index) => value - path[index]);
    // Always moving, and slower on a stop than between stops.
    expect(Math.min(...moves)).toBeGreaterThan(0.001);
    expect(moves[100]).toBeLessThan(moves[150] / 2);
    expect(flowAt(-1, 4)).toBe(0);
    expect(flowAt(2, 4)).toBeCloseTo(3, 6);
  });

  it("has no sudden change of speed on the camera's path", () => {
    const x = (position: number) => viewAt(position, views).x;
    const tiny = 1e-6;
    // Speed just before and just after the middle stop.
    expect((x(1) - x(1 - tiny)) / tiny).toBeCloseTo((x(1 + tiny) - x(1)) / tiny, 1);
  });

  it("fades a part in and out around its stop", () => {
    expect(presence(2, 2, 0.5)).toBe(1);
    expect(presence(2, 2.5, 0.5)).toBe(0);
    expect(presence(2, 1.8, 0.5)).toBeCloseTo(presence(2, 2.2, 0.5), 6);
  });

  it("lands exactly on each view and pulls back between close-ups", () => {
    views.forEach((view, index) => {
      const at = viewAt(index, views);
      expect(at.x).toBeCloseTo(view.x, 6);
      expect(at.y).toBeCloseTo(view.y, 6);
      expect(at.zoom).toBeCloseTo(view.zoom, 6);
    });
    expect(viewAt(1.5, views).zoom).toBeLessThan(1);
  });

  it("sets the current step on the near edge and leaves room for a tall card", () => {
    const [radius, gap] = [300, 120];
    const step = arcStep(gap, radius);
    expect(arcPoint(1, 1, radius, step, 400)).toEqual({ x: 0, y: 0, opacity: 1 });
    expect(arcPoint(2, 1, radius, step, 400).y).toBeCloseTo(gap, 6);
    expect(arcPoint(0, 1, radius, step, 400).y).toBeCloseTo(-gap, 6);
    expect(arcPoint(3, 0, radius, step, 400).opacity).toBeLessThan(arcPoint(1, 0, radius, step, 400).opacity);
    expect(arcPoint(2, 0, radius, step, 200).opacity).toBe(0);
    expect(arcStep(10, radius)).toBeCloseTo((20 * Math.PI) / 180, 6);
  });
});
