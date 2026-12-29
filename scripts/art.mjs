// Renders the banner (black hole) and the astronaut as looping dithered animations.
// No dependencies: node scripts/art.mjs [banner|astronaut]
import { clamp, smooth, rand, apng, dots } from './dither.mjs';

// ---------- thin line lettering
const arc = (cx, cy, r, a, b) => Array.from({ length: 17 }, (_, i) => { const t = (a + (b - a) * i / 16) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
const GLYPH = {
  S: [[...arc(0.36, 0.25, 0.25, -35, -270), ...arc(0.36, 0.75, 0.25, -90, 145)]],
  A: [[[0, 1], [0.36, 0], [0.72, 1]], [[0.13, 0.66], [0.59, 0.66]]],
  H: [[[0.04, 0], [0.04, 1]], [[0.68, 0], [0.68, 1]], [[0.04, 0.5], [0.68, 0.5]]],
  I: [[[0.36, 0], [0.36, 1]]], T: [[[0, 0], [0.72, 0]], [[0.36, 0], [0.36, 1]]],
  N: [[[0.04, 1], [0.04, 0], [0.68, 1], [0.68, 0]]],
  G: [[...arc(0.42, 0.5, 0.5, -45, -360).map(([x, y]) => [0.36 + (x - 0.42) * 0.8, y]), [0.4, 0.5]]],
  M: [[[0, 1], [0.04, 0], [0.36, 0.7], [0.68, 0], [0.72, 1]]],
  E: [[[0.64, 0], [0.08, 0], [0.08, 1], [0.64, 1]], [[0.08, 0.5], [0.56, 0.5]]],
};
function lettering(mask, w, word, cx, cy, size, pitch, weight) {
  let x0 = cx - ((word.length - 1) * pitch + 0.72 * size) / 2;
  for (const ch of word) {
    for (const line of GLYPH[ch]) for (let i = 1; i < line.length; i++) {
      const [ax, ay] = [x0 + line[i - 1][0] * size, cy + (line[i - 1][1] - 0.5) * size], [bx, by] = [x0 + line[i][0] * size, cy + (line[i][1] - 0.5) * size];
      for (let y = Math.floor(Math.min(ay, by) - weight - 1); y <= Math.max(ay, by) + weight + 1; y++) for (let x = Math.floor(Math.min(ax, bx) - weight - 1); x <= Math.max(ax, bx) + weight + 1; x++) {
        const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
        const c = clamp(weight / 2 + 0.5 - Math.hypot(x - ax - t * dx, y - ay - t * dy));
        if (c > mask[y * w + x]) mask[y * w + x] = c;
      }
    }
    x0 += pitch;
  }
}

// ---------- black hole: light paths bent by gravity around a spinning disk
function banner() {
  const W = 840, H = 300, K = 2, F = 30, IN = 2.4, OUT = 6.9, r = rand(4);
  const cam = 26, tilt = 0.15, zoom = 0.0425, roll = -0.13;
  const eye = [0, Math.sin(tilt) * cam, -Math.cos(tilt) * cam], fwd = eye.map((v) => -v / cam), up = [0, Math.cos(tilt), Math.sin(tilt)];
  const hits = [], sky = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = (x - W / 2 + 0.5) * zoom / cam, sy = -(y - H / 2 + 0.5) * zoom / cam;
    const a = sx * Math.cos(roll) - sy * Math.sin(roll), b = sx * Math.sin(roll) + sy * Math.cos(roll);
    let far = 99, v = [fwd[0] + a, fwd[1] + b * up[1], fwd[2] + b * up[2]]; const l = Math.hypot(...v); v = v.map((q) => q / l);
    let p = [...eye]; const h2 = (p[1] * v[2] - p[2] * v[1]) ** 2 + (p[2] * v[0] - p[0] * v[2]) ** 2 + (p[0] * v[1] - p[1] * v[0]) ** 2;
    const list = []; let fell = false;
    for (let i = 0; i < 900; i++) {
      const R = Math.hypot(...p); far = Math.min(far, R); if (R < 1) { fell = true; break; } if (R > 40) break;
      const dt = clamp(0.045 * R, 0.02, 0.6), g = -1.5 * h2 / R ** 5, q = [0, 0, 0];
      for (let j = 0; j < 3; j++) { v[j] += g * p[j] * dt; q[j] = p[j] + v[j] * dt; }
      if (p[1] * q[1] < 0) {
        const t = p[1] / (p[1] - q[1]), hx = p[0] + (q[0] - p[0]) * t, hz = p[2] + (q[2] - p[2]) * t, hr = Math.hypot(hx, hz);
        if (hr > IN && hr < OUT) list.push([hr, Math.atan2(hz, hx), hx / hr]);
      }
      p = q;
    }
    hits.push(list);
    if (!fell && far > 5.2 && r() < 0.0016) { sky[y * W + x] = 9; if (r() < 0.18) sky[y * W + x - 1] = 9; }
  }
  // streaky gas that repeats every third of a turn, so the loop is seamless
  const PH = 48, RD = 64, tex = [0, 1, 2].map(() => Float32Array.from({ length: PH * RD }, r));
  const gas = (n, rad, phi, scale) => {
    const u = ((phi / (Math.PI * 2 / 3)) % 1 + 1) % 1 * PH / scale[0], v = rad * scale[1] * 1.3, a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, M = PH / scale[0];
    const g = (i, j) => tex[n][(j & 63) * PH + (i % M)], s = fu * fu * (3 - 2 * fu), t = fv * fv * (3 - 2 * fv);
    return (g(a, b) * (1 - s) + g(a + 1, b) * s) * (1 - t) + (g(a, b + 1) * (1 - s) + g(a + 1, b + 1) * s) * t;
  };
  const mask = new Float32Array(W * K * H * K);
  lettering(mask, W * K, 'SAHITHI', 280, H * K / 2, 40, 52, 3.8);
  lettering(mask, W * K, 'SINGAMSETTI', W * K - 280, H * K / 2, 40, 47, 3.8);
  const quiet = new Uint8Array(W * H); // keep dots away from the letters
  for (let y = 0; y < H * K; y++) for (let x = 0; x < W * K; x++) if (mask[y * W * K + x] > 0) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) quiet[((y >> 1) + j) * W + (x >> 1) + i] = 1;
  const frames = [];
  for (let f = 0; f < F; f++) {
    const turn = f / F * Math.PI * 2 / 3, v = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      let light = sky[i], through = 1;
      for (const [rad, phi, side] of hits[i]) {
        const s = phi + 2.6 * Math.log(rad); // wind the gas into spirals
        const n = 0.45 * gas(0, rad, s + turn, [4, 2.2]) + 0.35 * gas(1, rad, s + turn, [2, 5]) + 0.2 * gas(2, rad, phi + turn, [1, 9]);
        const edge = smooth(IN, IN + 0.35, rad) * smooth(OUT, OUT - 3.6, rad);
        const beam = (1 - 0.42 * side * Math.sqrt(2.5 / rad)) ** 2.6; // the side moving toward us is brighter
        const a = clamp(edge * (0.25 + 1.5 * smooth(0.25, 0.75, n)));
        light += through * a * beam * 2.4 * (IN / rad) ** 1.35 * (0.35 + n);
        through *= 1 - a * 0.75;
      }
      v[i] = clamp(1 - Math.exp(-1.45 * light));
      const fx = Math.abs((i % W) / W - 0.5) * 2; v[i] *= quiet[i] ? 0 : 1 - 0.35 * smooth(0.9, 1, fx);
    }
    const o = dots(v, W, H, K);
    for (let i = 0; i < o.length; i++) if (mask[i] > 0) o[i] = Math.max(o[i], Math.round(mask[i] * 15));
    frames.push(o);
  }
  apng('banner.png', W * K, H * K, frames, 80);
}

// ---------- astronaut: a ray-marched model, slowly turning
function astronaut() {
  const W = 260, H = 290, K = 2, F = 32;
  const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  const box = (x, y, z, a, b, c, r) => { const X = Math.abs(x) - a + r, Y = Math.abs(y) - b + r, Z = Math.abs(z) - c + r; return len(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(Math.max(X, Y, Z), 0) - r; };
  const limb = (x, y, z, a, b, r0, r1, folds = 0) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return len(px - bx * t, py - by * t, pz - bz * t) - r0 - (r1 - r0) * t - folds * Math.sin(t * 26);
  };
  const torusY = (x, y, z, R, r) => Math.hypot(Math.hypot(x, z) - R, y) - r, torusZ = (x, y, z, R, r) => Math.hypot(Math.hypot(x, y) - R, z) - r;
  const mix = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  const A = { s: [0.56, 0.3, -0.02], e: [1.02, 0.02, 0.16], h: [1.12, 0.62, 0.42] }, B = { s: [-0.56, 0.3, -0.02], e: [-0.98, -0.2, 0.2], h: [-0.72, -0.62, 0.62] };
  let mat = 0;
  const map = (x, y, z) => {
    let d = 9; mat = 0;
    const use = (v, m) => { if (v < d) { d = v; mat = m; } };
    const Y = y - 1.12;
    let suit = mix(box(x, y - 0.02, z, 0.5, 0.52, 0.33, 0.24), len(x / 1.05, (y + 0.5) / 0.8, z) - 0.42, 0.2);
    suit += 0.008 * Math.sin(y * 34 + Math.sin(x * 5) * 1.5) * smooth(0.1, -0.4, y);
    for (const L of [A, B]) { suit = mix(suit, limb(x, y, z, L.s, L.e, 0.235, 0.19, 0.011), 0.1); suit = mix(suit, limb(x, y, z, L.e, L.h, 0.19, 0.155, 0.011), 0.06); }
    for (const s of [-1, 1]) { suit = mix(suit, limb(x, y, z, [0.23 * s, -0.6, 0], [0.36 * s, -1.2, 0.32], 0.27, 0.22, 0.012), 0.1); suit = mix(suit, limb(x, y, z, [0.36 * s, -1.2, 0.32], [0.32 * s, -1.85, 0], 0.22, 0.2, 0.012), 0.06); }
    use(suit, 1);
    use(len(x, Y, z) - 0.62, 2);
    use(len(x, Y, z - 0.17) - 0.52, 3);
    use(torusZ(x, Y, z - 0.42, 0.475, 0.045), 4);
    use(torusY(x, y - 0.56, z, 0.4, 0.075), 4);
    use(box(x, y - 0.2, z + 0.52, 0.5, 0.68, 0.24, 0.1), 2);
    use(box(Math.abs(x) - 0.63, Y + 0.02, z, 0.07, 0.17, 0.17, 0.05), 4);
    use(box(x, y - 0.02, z - 0.4, 0.27, 0.18, 0.1, 0.04), 2);
    use(box(x + 0.1, y - 0.07, z - 0.5, 0.1, 0.05, 0.02, 0.01), 5);
    use(Math.min(len(x - 0.08, y - 0.08, z - 0.5), len(x - 0.18, y - 0.08, z - 0.5)) - 0.034, 5);
    use(Math.min(limb(x, y, z, [0.2, -0.12, 0.44], [0.42, -0.3, 0.42], 0.035, 0.035), limb(x, y, z, [0.42, -0.3, 0.42], [0.58, -0.05, -0.2], 0.035, 0.035)), 5);
    for (const [L, open] of [[A, 1], [B, 0]]) {
      const [hx, hy, hz] = L.h, ux = L.h[0] - L.e[0], uy = L.h[1] - L.e[1], uz = L.h[2] - L.e[2], n = len(ux, uy, uz), u = [ux / n, uy / n, uz / n], at = (q) => [hx + u[0] * q, hy + u[1] * q, hz + u[2] * q];
      use(limb(x, y, z, at(-0.02), at(0.04), 0.185, 0.185), 4);
      let g = len(x - at(0.17)[0], y - at(0.17)[1], z - at(0.17)[2]) - 0.15;
      for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 0.085, p = at(0.24), q = at(open ? 0.46 - Math.abs(i - 1.4) * 0.03 : 0.34); g = mix(g, limb(x, y, z, [p[0] + o, p[1], p[2]], [q[0] + o * 1.6, q[1], q[2] + (open ? 0.02 : 0.1)], 0.05, 0.043), 0.03); }
      const p = at(0.14), s = open ? -1 : 1; g = mix(g, limb(x, y, z, p, [p[0] + s * 0.22, p[1] + 0.12, p[2] + 0.05], 0.055, 0.045), 0.04);
      use(g, 6);
    }
    return d;
  };
  const norm = (a) => { const l = len(...a); return a.map((v) => v / l); };
  const L1 = norm([-0.62, 0.62, 0.5]), L2 = norm([0.85, 0.25, -0.55]), r = rand(12);
  const stars = Array.from({ length: 70 }, () => [Math.floor(r() * W), Math.floor(r() * H), r()]);
  const render = (yaw, lift) => {
    const v = new Float32Array(W * H), c = Math.cos(yaw), s = Math.sin(yaw), ti = 0.1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const sx = (i - W * 0.485) / 96, sy = (H * 0.5 - j) / 96 + 0.42 - lift;
      const spin = (x, y, z) => { const q = z * Math.cos(ti) - x * 0, Y = y; return [x * c + q * s, Y - z * Math.sin(ti), -x * s + q * c]; };
      const rot = -0.12, X = sx * Math.cos(rot) - (sy - 0.4) * Math.sin(rot), Yy = sx * Math.sin(rot) + (sy - 0.4) * Math.cos(rot) + 0.4;
      const o = spin(X, Yy, 6), e = spin(X, Yy, 5), dir = norm(e.map((q, k) => q - o[k]));
      let t = 3.5, hit = false;
      for (let n = 0; n < 90 && t < 8.5; n++) { const d = map(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t); if (d < 0.0025) { hit = true; break; } t += d * 0.85; }
      if (!hit) continue;
      const p = [0, 1, 2].map((k) => o[k] + dir[k] * t), m = mat, E = 0.004;
      const n = norm([map(p[0] + E, p[1], p[2]) - map(p[0] - E, p[1], p[2]), map(p[0], p[1] + E, p[2]) - map(p[0], p[1] - E, p[2]), map(p[0], p[1], p[2] + E) - map(p[0], p[1], p[2] - E)]);
      // turn the lights with the camera so the lighting stays put on screen
      const wl = (l) => [l[0] * c + l[2] * s, l[1], -l[0] * s + l[2] * c], l1 = wl(L1), l2 = wl(L2), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const ao = clamp(0.25 + 0.75 * map(p[0] + n[0] * 0.14, p[1] + n[1] * 0.14, p[2] + n[2] * 0.14) / 0.14);
      let shadow = 1; for (let q = 0.05; q < 1.6;) { const d = map(p[0] + l1[0] * q + n[0] * 0.02, p[1] + l1[1] * q + n[1] * 0.02, p[2] + l1[2] * q + n[2] * 0.02); shadow = Math.min(shadow, 9 * d / q); if (d < 0.004) { shadow = 0; break; } q += Math.max(d, 0.03); }
      const k = dot(n, dir), ref = dir.map((q, a) => q - 2 * k * n[a]), rim = (1 - Math.abs(k)) ** 3;
      const key = Math.max(0, dot(n, l1)) * clamp(shadow), back = Math.max(0, dot(n, l2));
      let b;
      if (m === 3) { // visor: reflects a ringed planet, a horizon and the key light
        const vx = ref[0] * c - ref[2] * s, vy = ref[1], spec = Math.max(0, dot(ref, l1));
        const dx = vx - 0.3, dy = vy + 0.12, pr = Math.hypot(dx, dy), ring = Math.hypot(dx * 0.94 + dy * 0.34, (dy * 0.94 - dx * 0.34) * 3.6);
        b = 0.02 + 0.55 * smooth(0.55, 1, Math.hypot(vx, vy)) * (vy > 0 ? 0.7 : 0.35);
        if (pr < 0.25) b = 0.1 + 0.95 * smooth(0.25, -0.3, dx + dy * -0.7);
        if (ring > 0.37 && ring < 0.5 && (pr > 0.25 || dy * 0.94 - dx * 0.34 < 0)) b = 0.8;
        b += 1.6 * smooth(0.93, 0.99, spec) + 0.35 * rim;
      } else {
        const base = [0, 0.86, 1, 0, 0.5, 0.22, 0.62][m];
        b = base * (0.05 * ao + 1.02 * key * (0.4 + 0.6 * ao) + 0.5 * back) + 0.35 * rim * back * 2;
        if (m === 2) b += 0.35 * Math.max(0, dot(ref, l1)) ** 24;
      }
      v[j * W + i] = clamp(b ** 1.15 * 1.3) + 1e-4;
    }
    for (let j = H - 46; j < H; j++) for (let i = 0; i < W; i++) v[j * W + i] *= smooth(H, H - 46, j);
    for (const [x, y, q] of stars) if (!v[y * W + x]) v[y * W + x] = q > 0.25 ? 1 : 0;
    return dots(v, W, H, K);
  };
  const half = [];
  for (let i = 0; i <= F / 2; i++) { const s = Math.cos(i / F * Math.PI * 2); half.push(render(-0.18 + 0.3 * s, 0.035 * s)); }
  apng('astronaut.png', W * K, H * K, [...half, ...half.slice(1, -1).reverse()], 110);
}

const only = process.argv[2];
if (only !== 'astronaut') banner();
if (only !== 'banner') astronaut();
