import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCT_ARTICLE } from "../../client/src/data/built";
import { INSIGHT_PATHS } from "../../client/src/data/insights";
import { projects, PROJECT_SLUGS } from "../../client/src/data/work";

const publicDir = join(process.cwd(), "client/public");

describe("fonts", () => {
  const faces = readFileSync(join(publicDir, "fonts/fonts.css"), "utf8").match(/@font-face\s*{[^}]*}/g) ?? [];
  const inter = faces.filter((face) => face.includes("'Inter'"));
  const weightOf = (face: string) => face.match(/font-weight:\s*([^;]+);/)?.[1].trim();

  it("never declare Inter with a weight range, which would hide the full faces", () => {
    expect(inter.length).toBeGreaterThan(0);
    expect(inter.map(weightOf).filter((weight) => !/^\d+$/.test(weight ?? ""))).toEqual([]);
  });
  it("cover Latin text and the rupee sign at every weight used", () => {
    for (const weight of ["400", "500", "600", "700"]) {
      const ranges = inter.filter((face) => weightOf(face) === weight).join(" ");
      expect(ranges, weight).toContain("U+0000-00FF");
      expect(ranges.toUpperCase(), weight).toContain("U+20B9");
    }
  });
});

describe("work and product links", () => {
  it("point to articles that exist", () => {
    for (const path of Object.values(PRODUCT_ARTICLE)) expect(INSIGHT_PATHS).toContain(path);
  });
  it("list every project once, with its image files in place", () => {
    expect(projects.map((project) => project.slug).sort()).toEqual([...PROJECT_SLUGS].sort());
    for (const { image } of projects) {
      expect(existsSync(join(publicDir, image)), image).toBe(true);
      expect(existsSync(join(publicDir, image.replace(".webp", "-640.webp"))), image).toBe(true);
    }
  });
});
