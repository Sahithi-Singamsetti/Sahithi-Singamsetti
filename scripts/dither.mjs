// Shared helpers: film-grain dithering and animated PNG output.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const BG = [13, 17, 23], FG = [240, 243, 248];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rand = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// ---------- blue-noise threshold map (void and cluster), for film-like grain
export const N = 64;
export const blue = (() => {
  const K = [], out = new Float64Array(N * N), e = new Float64Array(N * N), on = new Uint8Array(N * N), r = rand(9);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = Math.min(x, N - x), b = Math.min(y, N - y); K.push(Math.exp(-(a * a + b * b) / 4.5)); }
  const put = (p, s) => { const px = p % N, py = p >> 6; on[p] = s > 0 ? 1 : 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) e[y * N + x] += s * K[((y - py) & 63) * N + ((x - px) & 63)]; };
  const find = (want, sign) => { let b = -1, v = Infinity; for (let i = 0; i < N * N; i++) if (on[i] === want && sign * e[i] < v) { v = sign * e[i]; b = i; } return b; };
  const start = 400;
  for (let i = 0; i < start;) { const p = Math.floor(r() * N * N); if (!on[p]) { put(p, 1); i++; } }
  for (let i = 0; i < 2000; i++) { const c = find(1, -1); put(c, -1); const v = find(0, 1); put(v, 1); if (v === c) break; }
  const init = on.slice(), e0 = e.slice();
  for (let k = start - 1; k >= 0; k--) { const c = find(1, -1); out[c] = k; put(c, -1); }
  on.set(init); e.set(e0);
  for (let k = start; k < N * N; k++) { const v = find(0, 1); out[v] = k; put(v, 1); }
  return out.map((v) => (v + 0.5) / (N * N));
})();

// ---------- animated PNG, 16 greys
export function apng(file, w, h, frames, delay) {
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(data.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
  const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
  const pal = Buffer.from(Array.from({ length: 16 }, (_, i) => BG.map((b, c) => Math.round(b + (FG[c] - b) * i / 15))).flat());
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([u32(w, h), Buffer.from([4, 3, 0, 0, 0])])), chunk('acTL', u32(frames.length, 0)), chunk('PLTE', pal)];
  let seq = 0;
  const row = Math.ceil(w / 2);
  frames.forEach((f, n) => {
    const raw = Buffer.alloc((row + 1) * h), prev = Buffer.alloc(row), cur = Buffer.alloc(row);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x += 2) cur[x >> 1] = (f[y * w + x] << 4) | (f[y * w + x + 1] || 0);
      const same = cur.equals(prev); // repeated rows become zeros
      raw[y * (row + 1)] = same ? 2 : 0;
      if (!same) cur.copy(raw, y * (row + 1) + 1);
      cur.copy(prev);
    }
    const data = deflateSync(raw, { level: 9, memLevel: 9 });
    const d = Buffer.alloc(6); d.writeUInt16BE(delay, 0); d.writeUInt16BE(1000, 2);
    parts.push(chunk('fcTL', Buffer.concat([u32(seq++, w, h, 0, 0), d])));
    parts.push(n ? chunk('fdAT', Buffer.concat([u32(seq++), data])) : chunk('IDAT', data));
  });
  parts.push(chunk('IEND', Buffer.alloc(0)));
  const out = Buffer.concat(parts);
  writeFileSync(new URL(`../assets/${file}`, import.meta.url), out);
  console.log(file, w, h, frames.length, 'frames', Math.round(out.length / 1024), 'KB');
}
// brightness grid -> dots, scaled up k times
export function dots(v, w, h, k) {
  const o = new Uint8Array(w * k * h * k);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (v[y * w + x] > blue[(y & 63) * N + (x & 63)])
    for (let j = 0; j < k; j++) o.fill(15, (y * k + j) * w * k + x * k, (y * k + j) * w * k + x * k + k);
  return o;
}
