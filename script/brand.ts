// Rebuilds every logo file from shared/brand.ts: npx tsx script/brand.ts
// Not part of the build; run it only when the logo changes. `sharp` is already installed by wrangler.
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { BRAND_COLOURS, LOCKUP_WIDTH, MARK_C, MARK_SIZE, MARK_T, SMALL_MARK_C, SMALL_MARK_T, WORDMARK } from "../shared/brand";

const root = path.resolve(import.meta.dirname, "..");
const PUBLIC = path.join(root, "client", "public");
const MASTERS = path.join(root, "brand");
const DESKTOP = path.join(root, "desktop");

type Colours = { ink: string; copper: string };
const MONO_BLACK: Colours = { ink: "#000", copper: "#000" };
const MONO_WHITE: Colours = { ink: "#fff", copper: "#fff" };

/** In one colour a slit on the cube's edge keeps the C and the T apart; in two, the colour does that. */
const markPaths = ({ ink, copper }: Colours) => {
  const slit = (x: number) => (ink === copper ? ` transform="translate(${x} 0)"` : "");
  return `<path fill="${ink}"${slit(-1.5)} d="${MARK_C}"/><path fill="${copper}"${slit(1.5)} d="${MARK_T}"/>`;
};
const smallMarkPaths = ({ ink, copper }: Colours) => `<path fill="${ink}" d="${SMALL_MARK_C}"/><path fill="${copper}" d="${SMALL_MARK_T}"/>`;
const svg = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${body}</svg>\n`;

const markSvg = (colours: Colours) => svg(MARK_SIZE, MARK_SIZE, markPaths(colours));
const lockupSvg = (colours: Colours) => svg(LOCKUP_WIDTH, MARK_SIZE, `${markPaths(colours)}<path fill="${colours.ink}" d="${WORDMARK}"/>`);

/** Browser-tab icon: no tile, and the ink flips with the browser's own light or dark theme. */
const faviconSvg = () => {
  const { onDark, onLight } = BRAND_COLOURS;
  const style = `<style>.c{fill:${onLight.ink}}.t{fill:${onLight.copper}}@media(prefers-color-scheme:dark){.c{fill:${onDark.ink}}.t{fill:${onDark.copper}}}</style>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 64 64">${style}<path class="c" d="${SMALL_MARK_C}"/><path class="t" d="${SMALL_MARK_T}"/></svg>\n`;
};

/** The mark centred on a black tile. `scale` is pixels per grid unit, so whole or half numbers stay sharp. */
function tile(size: number, scale: number, radius: number): Promise<Buffer> {
  const offset = (size - MARK_SIZE * scale) / 2;
  const paths = (size <= 48 ? smallMarkPaths : markPaths)(BRAND_COLOURS.onDark);
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#000"/><g transform="translate(${offset} ${offset}) scale(${scale})">${paths}</g></svg>`;
  return sharp(Buffer.from(source)).png({ compressionLevel: 9 }).toBuffer();
}

/** Packs PNGs into one .ico (PNG-in-ICO, read by every current browser and by Windows). */
function ico(images: ReadonlyArray<{ size: number; png: Buffer }>): Buffer {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  images.reduce((offset, { size, png }, index) => {
    const at = 6 + index * 16;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    return offset + png.length;
  }, header.length);
  return Buffer.concat([header, ...images.map((image) => image.png)]);
}

async function main() {
  await fs.mkdir(MASTERS, { recursive: true });
  const { onDark, onLight } = BRAND_COLOURS;
  const variants: ReadonlyArray<[string, Colours]> = [["on-dark", onDark], ["on-light", onLight], ["mono-black", MONO_BLACK], ["mono-white", MONO_WHITE]];
  await Promise.all(variants.flatMap(([name, colours]) => [
    fs.writeFile(path.join(MASTERS, `mark-${name}.svg`), markSvg(colours)),
    fs.writeFile(path.join(MASTERS, `logo-${name}.svg`), lockupSvg(colours)),
  ]));

  const [small, medium, large, apple, icon192, icon512, desktopIcon, tray] = await Promise.all([
    tile(16, 0.25, 2), tile(32, 0.5, 4), tile(48, 0.75, 6),
    tile(180, 2, 0), tile(192, 2, 0), tile(512, 5, 0),
    tile(512, 5.5, 112), tile(32, 0.5, 4),
  ]);
  const shareCard = await sharp(path.join(MASTERS, "share-card.svg")).png({ compressionLevel: 9, palette: true }).toBuffer();

  await Promise.all([
    fs.writeFile(path.join(PUBLIC, "favicon.svg"), faviconSvg()),
    fs.writeFile(path.join(PUBLIC, "favicon.ico"), ico([{ size: 16, png: small }, { size: 32, png: medium }, { size: 48, png: large }])),
    fs.writeFile(path.join(PUBLIC, "apple-touch-icon.png"), apple),
    fs.writeFile(path.join(PUBLIC, "icon-192.png"), icon192),
    fs.writeFile(path.join(PUBLIC, "icon-512.png"), icon512),
    fs.writeFile(path.join(PUBLIC, "share-card.png"), shareCard),
    fs.writeFile(path.join(DESKTOP, "build", "icon.png"), desktopIcon),
    fs.writeFile(path.join(DESKTOP, "src", "renderer", "icon.png"), desktopIcon),
    fs.writeFile(path.join(DESKTOP, "src", "renderer", "tray.png"), tray),
  ]);
}

main().catch((error: unknown) => {
  console.error("Could not rebuild the brand files:", error);
  process.exitCode = 1;
});
