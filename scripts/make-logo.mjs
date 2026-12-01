// Generates the Yumlly pixel logo: brand files in brand/logo and the app's icons and splash.
// Run: node scripts/make-logo.mjs   (no dependencies)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const out = new URL("../brand/logo/", import.meta.url);
const appAssets = new URL("../apps/mobile/assets/", import.meta.url);
mkdirSync(out, { recursive: true });

// x = ink. The apple's shine and face are left empty, so the background shows through them.
// The app draws the same bitmaps (src/components/Logo.tsx).
const { apple: APPLE, word: WORD } = JSON.parse(readFileSync(new URL("../apps/mobile/src/components/logoArt.json", import.meta.url), "utf8"));

const BLACK = "#0b0b0c";
const WHITE = "#ffffff";

/** A rectangle for every horizontal run of ink, for a bitmap drawn at (x, y) with square cells. */
function runs(bitmap, x, y, cell) {
  return bitmap.flatMap((row, j) =>
    [...row.matchAll(/x+/g)].map((m) => ({ x: x + m.index * cell, y: y + j * cell, w: m[0].length * cell, h: cell }))
  );
}

function svg({ width, height, background, layers }) {
  const body = layers
    .map(({ color, rects }) => `<path fill="${color}" d="${rects.map((r) => `M${r.x} ${r.y}h${r.w}v${r.h}h-${r.w}z`).join("")}"/>`)
    .join("");
  const bg = background ? `<rect width="${width}" height="${height}" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${bg}${body}</svg>\n`;
}

function png({ width, height, background, layers }) {
  const stride = width * 4 + 1; // each row starts with a filter byte
  const pixels = Buffer.alloc(stride * height);
  const fill = ({ x, y, w, h }, color) => {
    const rgba = Buffer.from(`${color.slice(1)}ff`, "hex");
    for (let j = y; j < y + h; j++) pixels.fill(rgba, j * stride + 1 + x * 4, j * stride + 1 + (x + w) * 4);
  };
  if (background) fill({ x: 0, y: 0, w: width, h: height }, background);
  for (const { color, rects } of layers) for (const r of rects) fill(r, color);

  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function save(name, art) {
  writeFileSync(new URL(`${name}.svg`, out), svg(art));
  writeFileSync(new URL(`${name}.png`, out), png(art));
}

// Layouts, in pixels, with a clear margin of two word cells on every side.
const U = 32;
const mark = (color) => ({
  width: 15 * U, height: 17 * U,
  layers: [{ color, rects: runs(APPLE, 2 * U, 2 * U, U) }]
});
const horizontal = (color) => ({
  width: 58 * U, height: 17 * U,
  layers: [{ color, rects: [...runs(APPLE, 2 * U, 2 * U, U), ...runs(WORD, 17 * U, 6 * U, U)] }]
});
const stacked = (color) => ({
  width: 43 * U, height: 41 * U,
  layers: [{ color, rects: [...runs(APPLE, 10.5 * U, 2 * U, 2 * U), ...runs(WORD, 2 * U, 32 * U, U)] }]
});
const icon = (color, background) => ({
  width: 1024, height: 1024, background,
  layers: [{ color, rects: runs(APPLE, 204, 148, 56) }]
});

for (const [tone, color] of [["black", BLACK], ["white", WHITE]]) {
  save(`yumlly-mark-${tone}`, mark(color));
  save(`yumlly-horizontal-${tone}`, horizontal(color));
  save(`yumlly-stacked-${tone}`, stacked(color));
}
save("yumlly-app-icon-black", icon(WHITE, BLACK));
save("yumlly-app-icon-white", icon(BLACK, WHITE));

// The app itself uses the black variant: white pixels on black.
const appArt = (name, art) => writeFileSync(new URL(`${name}.png`, appAssets), png(art));
const centred = (size, cell, background) => ({
  width: size, height: size, background,
  layers: [{ color: WHITE, rects: runs(APPLE, Math.floor((size - 11 * cell) / 2), Math.floor((size - 13 * cell) / 2), cell) }]
});
appArt("icon", centred(1024, 56, BLACK));
appArt("adaptive-icon", centred(1024, 40)); // inside Android's safe circle; app.json supplies the black
appArt("notification-icon", centred(96, 6)); // Android tints the white shape itself
appArt("favicon", centred(48, 3, BLACK));
appArt("splash", {
  width: 1024, height: 1024,
  // Small enough to survive the round crop of the Android splash screen.
  layers: [{ color: WHITE, rects: [...runs(APPLE, 336, 216, 32), ...runs(WORD, 200, 696, 16)] }]
});

// One overview picture: white side, black side.
const panel = (x, ink) => [
  { color: ink, rects: [...runs(APPLE, x + 268, 90, 24), ...runs(WORD, x + 127, 462, 14)] },
  { color: ink, rects: [...runs(APPLE, x + 184, 668, 8), ...runs(WORD, x + 304, 692, 8)] }
];
writeFileSync(
  new URL("yumlly-preview.png", out),
  png({
    width: 1600, height: 860, background: WHITE,
    layers: [{ color: BLACK, rects: [{ x: 800, y: 0, w: 800, h: 860 }] }, ...panel(0, BLACK), ...panel(800, WHITE)]
  })
);
console.log("Logo files written to brand/logo");
