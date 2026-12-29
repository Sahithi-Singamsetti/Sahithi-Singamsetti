// Renders the looping project art. Run: node scripts/cards.mjs [name]
import { clamp, smooth, rand, apng, dots } from './dither.mjs';

const W = 330, H = 165, K = 2, F = 24, TAU = Math.PI * 2;
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const starfield = (seed) => { const r = rand(seed); return Array.from({ length: 60 }, () => [Math.floor(r() * W), Math.floor(r() * H)]); };
const film = (name, draw, seed = 3) => {
  const stars = starfield(seed);
  apng(`card-${name}.png`, W * K, H * K, Array.from({ length: F }, (_, f) => {
    const v = new Float32Array(W * H).fill(-1);
    draw(v, f / F * TAU);
    for (const [x, y] of stars) if (v[y * W + x] < 0) v[y * W + x] = 1;
    return dots(v, W, H, K);
  }), 90);
};

// Shade a signed-distance scene with a key light, a rim light and soft shadow.
function march(v, map, { eye, look = [0, 0, 0], fov = 1.5, light = norm([-0.6, 0.75, 0.5]), far = 14, tone = () => 1 }) {
  const f = norm(look.map((q, i) => q - eye[i])), r = norm([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = (x - W / 2) / H * fov, b = -(y - H / 2) / H * fov, d = norm(f.map((q, i) => q * 2 + r[i] * a + u[i] * b));
    let t = 0.5, hit = false;
    for (let i = 0; i < 110 && t < far; i++) { const q = map(eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t); if (q < 0.003) { hit = true; break; } t += q * 0.8; }
    if (!hit) continue;
    const p = eye.map((q, i) => q + d[i] * t), E = 0.004;
    const n = norm([0, 1, 2].map((i) => { const e = [0, 0, 0]; e[i] = E; return map(p[0] + e[0], p[1] + e[1], p[2] + e[2]) - map(p[0] - e[0], p[1] - e[1], p[2] - e[2]); }));
    let sh = 1; for (let q = 0.06; q < 3;) { const m = map(p[0] + light[0] * q, p[1] + light[1] * q, p[2] + light[2] * q); sh = Math.min(sh, 8 * m / q); if (m < 0.002) { sh = 0; break; } q += Math.max(m, 0.04); }
    const rim = (1 - Math.abs(dot(n, d))) ** 3;
    v[y * W + x] = clamp((0.05 + Math.max(0, dot(n, light)) * clamp(sh) + 0.4 * rim) * tone(p, t)) ** 1.15;
  }
}

const cards = {
  // a city of bars rising and falling
  procuredata: () => film('procuredata', (v, t) => {
    const G = 13, A = 17, B = 8.5, r = rand(8), seeds = Array.from({ length: G * G }, () => [r(), r() * TAU]);
    const col = (x, y0, y1, c) => { for (let y = Math.max(0, Math.ceil(y0)); y < Math.min(H, y1); y++) v[y * W + x] = c(y); };
    for (let s = 0; s <= 2 * (G - 1); s++) for (let i = Math.max(0, s - G + 1); i <= Math.min(G - 1, s); i++) {
      const j = s - i, [amp, ph] = seeds[i * G + j], hill = Math.exp(-((i - 5) ** 2 + (j - 5) ** 2) / 11);
      const h = 4 + 88 * hill * (0.3 + 0.7 * amp) + 7 * amp + 6 * Math.sin(t + ph) * (0.4 + hill);
      const cx = W / 2 + (i - j) * A, cy = 58 + s * B * 0.9 - h, fade = smooth(-3, 4, s) * (0.22 + 0.78 * smooth(8, 46, h)) * smooth(12, 5, Math.abs(i - j));
      for (let x = Math.ceil(cx - A + 3); x < cx + A - 3; x++) {
        if (x < 0 || x >= W) continue;
        const k = (x - cx) / (A - 3), top = cy - (B - 1.5) * (1 - Math.abs(k)), mid = cy + (B - 1.5) * (1 - Math.abs(k)), base = mid + h + 12;
        col(x, mid, base, (y) => fade * (k < 0 ? 0.62 : 0.13) * (1 - 0.8 * clamp((y - mid) / (h + 12))));
        col(x, top, mid, () => fade * (0.9 + 0.1 * hill));
      }
    }
  }),
  // ridgelines, like the radio signal of a pulsar
  sentiment: () => film('sentiment', (v, t) => {
    const r = rand(31), L = 25;
    for (let l = 0; l < L; l++) {
      const base = 46 + l * 4.6, w = Array.from({ length: 9 }, () => [0.3 + r() * 0.7, 0.05 + r() * 0.22, r() * TAU, Math.floor(r() * 3) - 1]);
      const peaks = Array.from({ length: 5 }, () => [(r() - 0.5) * 92, 5 + r() * 9, 6 + r() * 15, r() * TAU]);
      let last = null;
      for (let x = 26; x < W - 26; x++) {
        const c = x - W / 2, env = Math.exp(-(c * c) / 3000); let h = 0;
        for (const [a, f, p, s] of w) h += a * Math.sin(c * f + p + s * t) * (0.35 + env * 1.1);
        for (const [m, s, a, p] of peaks) h += a * (0.75 + 0.25 * Math.sin(t + p)) * Math.exp(-((c - m) ** 2) / (2 * s * s));
        const top = Math.round(base - Math.max(-1, h)), edge = smooth(26, 62, x) * smooth(W - 26, W - 62, x);
        for (let y = Math.max(0, top); y < Math.min(H, base + 4); y++) v[y * W + x] = 0.3 * edge * (1 - (y - top) / 16);
        const from = last === null ? top : Math.min(top, last), to = last === null ? top : Math.max(top, last);
        for (let y = Math.max(0, from); y <= Math.min(H - 1, to); y++) v[y * W + x] = 0.12 + 0.95 * edge;
        last = top;
      }
    }
  }, 5),
  // a cursor landing on a liquid surface
  adclick: () => film('adclick', (v, t) => {
    const P = [[0, 0], [0, -1.6], [0.38, -1.24], [0.62, -1.8], [0.87, -1.69], [0.63, -1.14], [1.13, -1.14]].map(([x, y]) => [x * 0.98, y * 0.98]);
    const poly = (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = x - P[i][0], wy = y - P[i][1], q = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = Math.min(d, (wx - ex * q) ** 2 + (wy - ey * q) ** 2); const a = y >= P[i][1], b = y < P[j][1], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * Math.sqrt(d); };
    const lift = 2.36 + 0.09 * Math.sin(t), ca = 1, sa = 0, yaw = 0.3 + 0.2 * Math.sin(t), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const map = (x, y, z) => {
      const R = Math.hypot(x, z), wave = 0.085 * Math.sin(R * 5.2 - t * 2) * Math.exp(-R * 0.3) * smooth(0, 0.5, R);
      const X = x * cy + z * sy, Z = -x * sy + z * cy, Y = y - lift, a = X * ca - Y * sa + 0.5, b = X * sa + Y * ca;
      const e = poly(a, b), k = Math.abs(Z) - 0.17, arrow = Math.min(Math.max(e, k), 0) + Math.hypot(Math.max(e, 0), Math.max(k, 0)) - 0.06;
      return Math.min(arrow, (y + wave) * 0.8);
    };
    march(v, map, { eye: [0, 2.5, 6.2], look: [0, 1.0, 0], fov: 1.12, far: 13, light: norm([-0.45, 0.5, 0.85]), tone: (p) => (p[1] < 0.1 ? 0.85 * smooth(5.5, 0.6, Math.hypot(p[0], p[2])) : 1.25) });
  }, 7),
  // b d p q: one shape, four letters
  recherche: () => film('recherche', (v, t) => {
    const cap = (x, y, z, a, b, r) => Math.hypot(x, y - clamp(y, a, b), z) - r;
    const letters = [[-2.55, 1, 1], [-0.85, -1, 1], [0.85, 1, -1], [2.55, -1, -1]].map(([x, sx, sy], i) => { const a = 0.55 * Math.sin(t + i * 1.1); return [x, sx, sy, Math.cos(a), Math.sin(a), 0.1 * Math.sin(t + i * 1.6)]; });
    const map = (x, y, z) => {
      let d = 9;
      for (const [cx, sx, sy, c, s, up] of letters) {
        const px = x - cx, X = (px * c + z * s) * sx, Z = -px * s + z * c, Y = (y - up) * sy + 0.32;
        if (Math.abs(px) > 1.7) { d = Math.min(d, Math.abs(px) - 1.2); continue; }
        d = Math.min(d, Math.hypot(Math.hypot(X - 0.05, Y) - 0.47, Z) - 0.17, cap(X + 0.42, Y, Z, -0.47, 1.12, 0.17));
      }
      return d;
    };
    march(v, map, { eye: [0, 0.3, 8], fov: 0.9, far: 11, tone: () => 1.2 });
  }, 9),
};
const only = process.argv[2];
for (const [name, run] of Object.entries(cards)) if (!only || only === name) run();
