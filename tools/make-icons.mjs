// アイコン（icon-180.png / icon-512.png）を作り直す。外部ライブラリなし。
//   node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;

// 夕方の砂：まっすぐな筋と、苔をまとった石のまわりの波紋。座標は 0〜1。
const SX = 0.6, SY = 0.44, GAP = 0.052, RINGS = 4;
const stoneR = a => 0.15 * (1 + 0.13 * Math.cos(2 * (a - 0.5)) + 0.04 * Math.cos(3 * a + 1) + 0.025 * Math.cos(5 * a + 2));
const mossR = a => stoneR(a) * 1.16 + 0.012;
// 砂の高さ（筋の山と溝）
function height(x, y) {
  const dx = x - SX, dy = y - SY, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) - mossR(a);
  const zone = RINGS * GAP, ring = Math.cos(TAU * d / GAP), line = -Math.cos(TAU * y / GAP);
  const t = clamp((d - zone) / (GAP * 0.6), 0, 1);
  return d < 0 ? 0 : ring * (1 - t) + line * t;
}
function pixel(x, y) {
  const L = [-0.55, 0.62, 0.56];                                                 // 左下からの夕日
  const e = 0.004, hx = (height(x + e, y) - height(x - e, y)) / (2 * e), hy = (height(x, y + e) - height(x, y - e)) / (2 * e);
  const k = 0.0045, nx = -hx * k, ny = -hy * k, nl = Math.hypot(nx, ny, 1);
  const ndl = (nx * L[0] + ny * L[1] + L[2]) / nl;
  const sand = [226, 204, 178], light = [255, 226, 192];
  let c = sand.map((v, i) => v * light[i] / 255 * (0.5 + 0.6 * ndl / 0.56));
  const dx = x - SX, dy = y - SY, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy);
  // 石の影（右上へ）
  const sdx = x - SX - 0.05, sdy = y - SY + 0.045, sa = Math.atan2(sdy, sdx), sd = Math.hypot(sdx, sdy) - stoneR(sa);
  if (sd < 0.03) c = mix(c, [70, 44, 52], 0.42 * clamp((0.03 - sd) / 0.04, 0, 1));
  // 苔
  if (r < mossR(a)) {
    const n = Math.sin(x * 210) * Math.sin(y * 190) + Math.sin(x * 97 + y * 133);
    c = mix([70, 92, 46], [104, 122, 58], clamp(0.5 + n * 0.3, 0, 1));
  }
  // 石
  if (r < stoneR(a)) {
    const lit = clamp(0.5 + (dx * L[0] + dy * L[1]) / 0.15 * 0.55 + (0.15 - r) * 1.2, 0, 1);
    c = mix([62, 60, 64], [190, 176, 160], lit);
    const sp = Math.sin(x * 431 + Math.sin(y * 77) * 3) * Math.sin(y * 389);
    if (sp > 0.93) c = mix(c, [235, 225, 210], 0.35);
    const edge = stoneR(a) - r;
    if (edge < 0.012) c = mix(c, [40, 36, 40], 0.35 * (1 - edge / 0.012));
  }
  return c;
}
function crc32(buf) { let c, crc = ~0; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); }
function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1)), SS = 3;
  for (let j = 0; j < size; j++) {
    raw[j * (size * 3 + 1)] = 0;
    for (let i = 0; i < size; i++) {
      let acc = [0, 0, 0];
      for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) { const p = pixel((i + (a + 0.5) / SS) / size, (j + (b + 0.5) / SS) / size); acc = acc.map((v, k) => v + p[k]); }
      const o = j * (size * 3 + 1) + 1 + i * 3;
      for (let k = 0; k < 3; k++) raw[o + k] = clamp(Math.round(acc[k] / (SS * SS)), 0, 255);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const s of [180, 512]) { writeFileSync(join(root, `icon-${s}.png`), png(s)); console.log(`icon-${s}.png`); }
