// Generates placeholder app icons (yellow background, camera-lens mark) with no dependencies.
// Replace apps/mobile/assets/*.png with real brand artwork before shipping.
//   node scripts/make-icons.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps", "mobile", "assets");

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixel(x, y);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

const INK = [11, 11, 12, 255];
const WHITE_PX = [255, 255, 255, 255];
const CLEAR = [0, 0, 0, 0];

/** Minimal lens mark: a thin ring and a solid centre, anti-aliased. */
function mark(size, fg, background, scale = 1) {
  const c = size / 2;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
  const edge = (d, r) => Math.min(1, Math.max(0, (r - d) * size + 0.5)); // 1 inside, 0 outside
  return (x, y) => {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / size / scale;
    const ring = edge(d, 0.3) * (1 - edge(d, 0.245));
    const dot = edge(d, 0.1);
    const t = Math.max(ring, dot);
    if (background[3] === 0) return [...fg.slice(0, 3), Math.round(255 * t)];
    return mix(background, fg, t);
  };
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "icon.png"), png(1024, 1024, mark(1024, WHITE_PX, INK)));
// Android adaptive icons are cropped to a circle/squircle: keep the mark inside the safe zone.
fs.writeFileSync(path.join(out, "adaptive-icon.png"), png(1024, 1024, mark(1024, WHITE_PX, CLEAR, 0.66)));
fs.writeFileSync(path.join(out, "splash.png"), png(1024, 1024, mark(1024, INK, CLEAR, 0.5)));
fs.writeFileSync(path.join(out, "favicon.png"), png(48, 48, mark(48, WHITE_PX, INK)));
// Android status-bar icon: white silhouette on transparent (Android tints it).
const WHITE = [255, 255, 255, 255];
fs.writeFileSync(
  path.join(out, "notification-icon.png"),
  png(96, 96, (x, y) => {
    const d = Math.hypot(x + 0.5 - 48, y + 0.5 - 48) / 96;
    return d < 0.13 || (d >= 0.22 && d < 0.4) ? WHITE : CLEAR;
  })
);
console.log(`Wrote icons to ${out}`);
