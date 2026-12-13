// Dependency-free icon generator: draws the Overlap Venn logo (two overlapping
// translucent white circles on indigo; the overlap renders brighter) and encodes
// PNGs with Node's built-in zlib. Outputs icons/icon-192.png, icon-512.png,
// icon-180.png (apple-touch) and icon-512-maskable.png.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, 'icons');

// ---------- minimal PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter: none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Venn logo rasterizer ----------
const INDIGO = [79, 70, 229]; // #4f46e5
const WHITE = [255, 255, 255];
const CIRCLE_ALPHA = 0.72;

function coverage(radius, dist) {
  // 1px-smoothed edge
  const v = radius - dist + 0.5;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function renderVenn(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.78 : 1; // maskable icons keep content inside the safe zone
  const r = size * 0.27 * scale;
  const cx1 = size * (0.5 - 0.12 * scale);
  const cx2 = size * (0.5 + 0.12 * scale);
  const cy = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let [cr, cg, cb] = INDIGO;
      const d1 = Math.hypot(x - cx1, y - cy);
      const d2 = Math.hypot(x - cx2, y - cy);
      const a1 = CIRCLE_ALPHA * coverage(r, d1);
      const a2 = CIRCLE_ALPHA * coverage(r, d2);
      cr = cr * (1 - a1) + WHITE[0] * a1;
      cg = cg * (1 - a1) + WHITE[1] * a1;
      cb = cb * (1 - a1) + WHITE[2] * a1;
      cr = cr * (1 - a2) + WHITE[0] * a2;
      cg = cg * (1 - a2) + WHITE[1] * a2;
      cb = cb * (1 - a2) + WHITE[2] * a2;
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(cr);
      rgba[i + 1] = Math.round(cg);
      rgba[i + 2] = Math.round(cb);
      rgba[i + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(outDir, { recursive: true });
const targets = [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['icon-180.png', 180, {}],
  ['icon-512-maskable.png', 512, { maskable: true }],
];
for (const [name, size, opts] of targets) {
  writeFileSync(join(outDir, name), renderVenn(size, opts));
  console.log(`icons/${name} (${size}x${size})`);
}