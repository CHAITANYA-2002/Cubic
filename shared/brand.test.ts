import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_COLOURS, LOCKUP_WIDTH, MARK_C, MARK_SIZE, MARK_T, SMALL_MARK_C, SMALL_MARK_T, WORDMARK } from "./brand";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const publicFile = (url: string) => path.join(root, "client", "public", url.split("?")[0]);

describe("brand files", () => {
  it("keeps the intro's inline logo in step with shared/brand.ts", () => {
    const html = read("client/index.html");
    expect(html).toContain(`viewBox="0 0 ${LOCKUP_WIDTH} ${MARK_SIZE}"`);
    [MARK_C, MARK_T, WORDMARK].forEach((shape) => expect(html).toContain(shape));
  });

  it("draws the favicon from the small mark, for light and dark browser themes", () => {
    const favicon = read("client/public/favicon.svg");
    [SMALL_MARK_C, SMALL_MARK_T, BRAND_COLOURS.onLight.ink, BRAND_COLOURS.onDark.ink].forEach((part) => expect(favicon).toContain(part));
  });

  it("links only icons that exist", () => {
    const links = Array.from(read("client/index.html").matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*href="([^"]+)"/g), (match) => match[1]);
    const manifest = JSON.parse(read("client/public/site.webmanifest")) as { icons: Array<{ src: string }> };
    expect(links).toHaveLength(4);
    [...links, ...manifest.icons.map((icon) => icon.src)].forEach((url) => expect(existsSync(publicFile(url)), url).toBe(true));
  });

  it("redirects the old brand image links to files that exist", () => {
    const rules = Array.from(read("script/seo-files.ts").matchAll(/^(\/\S+\.(?:png|svg)) (\/\S+) 301\r?$/gm), (match) => [match[1], match[2]]);
    expect(rules.map(([from]) => from)).toEqual(["/og.png", "/favicon.png", "/logo-mark.svg"]);
    rules.forEach(([from, to]) => {
      expect(existsSync(publicFile(from)), from).toBe(false);
      expect(existsSync(publicFile(to)), to).toBe(true);
    });
  });

  it("leaves no trace of the old cube", () => {
    const sources = ["client/index.html", "client/src/components/site/Logo.tsx", "client/src/seo/meta.ts"].map(read).join("\n");
    expect(sources).not.toMatch(/2b8f83|123d38|M20 4 34 12|logo-mark\.svg|favicon\.png|\/og\.png/);
  });
});
