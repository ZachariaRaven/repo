/* Toy car lab: physics engine.
 * The car is a lattice of point masses (nodes) and springs (beams).
 * Each beam is elastic, then yields (permanent dent), then breaks.
 * Parts are different lattices. Breakable joints hold them together.
 * Units: metre, kilogram, second, newton. Axes: +x front, +y up, +z right. */
(function (root) {
'use strict';
const G = 9.81;

const MATERIALS = {
  abs:  { name: 'ABS plastic', mass: 0.45, K: 1.5e4, ey: 0.045, hard: 0.5, eb: 0.55, zeta: 0.07, mu: 0.45, joint: 26,  cold: 0.010, soft: 0.0060, note: 'Tough. It dents, then it tears.' },
  zinc: { name: 'Die-cast zinc', mass: 1.30, K: 4.4e4, ey: 0.040, hard: 0.9, eb: 0.30, zeta: 0.04, mu: 0.30, joint: 80,  cold: 0.004, soft: 0.0015, note: 'Heavy and stiff. It keeps its dents.' },
  wood: { name: 'Beech wood', mass: 0.40, K: 2.0e4, ey: 0.060, hard: 0.1, eb: 0.09, zeta: 0.10, mu: 0.50, joint: 24,  cold: 0.001, soft: 0.0010, note: 'Stiff. It cracks and does not bend much.' },
  tpu:  { name: 'Soft rubber', mass: 0.50, K: 3.6e3, ey: 0.40, hard: 0.5, eb: 1.20, zeta: 0.20, mu: 0.85, joint: 45,  cold: 0.006, soft: 0.0040, note: 'Flexible. It goes back to its shape.' },
};

const PARTS = [
  { id: 'chassis', name: 'Chassis', kf: 1.35 },
  { id: 'bumperR', name: 'Rear bumper', kf: 0.8 },
  { id: 'bumperF', name: 'Front bumper', kf: 0.8 },
  { id: 'hood', name: 'Hood', kf: 0.8 },
  { id: 'deck', name: 'Rear deck', kf: 0.9 },
  { id: 'doorL', name: 'Left door', kf: 0.7 },
  { id: 'doorR', name: 'Right door', kf: 0.7 },
  { id: 'tub', name: 'Seat tub', kf: 0.9 },
  { id: 'cabin', name: 'Cabin', kf: 0.55 },
  { id: 'wing', name: 'Rear wing', kf: 0.35 },
  { id: 'wheelFL', name: 'Front left wheel', kf: 0.5 },
  { id: 'wheelFR', name: 'Front right wheel', kf: 0.5 },
  { id: 'wheelRL', name: 'Rear left wheel', kf: 0.5 },
  { id: 'wheelRR', name: 'Rear right wheel', kf: 0.5 },
];
const P = {}; PARTS.forEach((p, i) => { P[p.id] = i; });

/* ---------- Shape of the car (millimetres) ---------- */
function curve(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const a = pts[Math.max(0, i - 2)], b = pts[i - 1], c = pts[i], d = pts[Math.min(pts.length - 1, i + 1)];
    const u = (x - b[0]) / (c[0] - b[0]), w = c[0] - b[0];
    const mb = (c[1] - a[1]) / (c[0] - a[0]) * w, mc = (d[1] - b[1]) / (d[0] - b[0]) * w;
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * b[1] + (u3 - 2 * u2 + u) * mb + (3 * u2 - 2 * u3) * c[1] + (u3 - u2) * mc;
  }
  return pts[pts.length - 1][1];
}
const TOP = [[-118, 47], [-92, 52], [-66, 52], [-40, 51], [0, 50], [40, 50], [66, 51], [92, 47], [118, 38]];
const BOT = [[-118, 19], [-92, 14], [0, 13], [92, 14], [118, 16]];
/* Map a box point to a box with ellipsoid corners. */
function roundBox(q, h, r) {
  const d = [0, 0, 0]; let m = 0, l = 0;
  for (let i = 0; i < 3; i++) { d[i] = Math.max(Math.abs(q[i]) - (h[i] - r[i]), 0) / r[i]; m = Math.max(m, d[i]); l += d[i] * d[i]; }
  if (l < 1e-12) return q;
  const s = m / Math.sqrt(l);
  return q.map((v, i) => d[i] > 0 ? Math.sign(v) * (h[i] - r[i] + r[i] * d[i] * s) : v);
}
function warpBody(x, v, t) {
  const hw = 49, w = 2 * v - 1;
  const q = roundBox([x, w * 18, t * hw], [118, 18, hw], [18, 8.5, 13]);
  const u = q[0] / 118, top = curve(TOP, q[0]), bot = curve(BOT, q[0]);
  const yy = q[1] / 18;
  let z = q[2] * (1 - 0.05 * u * u * u * u) * (1 - 0.035 * (yy - 0.05) * (yy - 0.05));
  const y = (top + bot) / 2 + yy * (top - bot) / 2 + 1.6 * Math.max(0, yy) * (1 - t * t);
  return [q[0] + Math.sign(u) * Math.pow(Math.abs(u), 6) * 4 * (1 - t * t), y, z];
}
function warpCabin(s, v, t) {
  const L = (a, b) => a + (b - a) * v;
  const x0 = L(-70, -40), x1 = L(47, 9), hx = (x1 - x0) / 2, hz = L(45.5, 35);
  const q = roundBox([(2 * s - 1) * hx, v * 29, t * hz], [hx, 29, hz], [9, 7, 10]);
  const e = q[0] / hx;
  return [(x0 + x1) / 2 + q[0] + Math.sign(e) * Math.pow(Math.abs(e), 4) * 4 * (1 - t * t), 48.5 + q[1] + 1.6 * v * (1 - t * t), q[2]];
}
function warpWing(s, v, t) {
  const q = roundBox([(2 * s - 1) * 11, (2 * v - 1) * 2.5, t * 47], [11, 2.5, 47], [4, 2.2, 5]);
  return [-101 + q[0], 70 + q[1] - 0.12 * q[0] + 1.5 * (1 - t * t), q[2]];
}

const BX = [-118, -92, -66, -40, -12, 14, 40, 66, 92, 118], BV = [0, 0.5, 1], BT = [-1, -0.64, 0, 0.64, 1];
const CS = [0, 0.25, 0.5, 0.75, 1], CV = [0, 1], CT = [-1, -0.4, 0.4, 1];
const WS = [0, 1], WV = [0, 1], WT = [-1, -0.5, 0, 0.5, 1];
const WHEEL = { R: 19, ring: 16, rad: 3, NR: 16, z0: 36, z1: 50, yc: 19, xF: 70, xR: -68, arch: 22.5 };

function buildCar() {
  const pos = [], part = [], rad = [], beams = [], cells = [], wheels = [];
  const add = (p, pt, r) => { pos.push(p[0] / 1000, p[1] / 1000, p[2] / 1000); part.push(pt); rad.push(r / 1000); return part.length - 1; };
  const dist = (a, b) => Math.hypot(pos[3 * a] - pos[3 * b], pos[3 * a + 1] - pos[3 * b + 1], pos[3 * a + 2] - pos[3 * b + 2]);
  const seen = new Set();
  const beam = (a, b, type, kf) => { const key = a < b ? a + '_' + b : b + '_' + a; if (a === b || seen.has(key)) return; seen.add(key); beams.push({ a, b, type, kf, L: dist(a, b) }); };

  function grid(name, A, B, C, warp, partFn) {
    const map = new Map();
    const node = (pt, i, j, k) => { const key = pt + ':' + i + ':' + j + ':' + k; if (!map.has(key)) map.set(key, add(warp(A[i], B[j], C[k]), pt, 1)); return map.get(key); };
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) for (let k = 0; k < C.length - 1; k++) {
      const pt = partFn(i, j, k), n = [];
      for (let c = 0; c < 8; c++) n.push(node(pt, i + (c & 1), j + (c >> 1 & 1), k + (c >> 2 & 1)));
      cells.push({ grid: name, i, j, k, part: pt, n });
      const kf = PARTS[pt].kf;
      for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
        const bits = (a ^ b).toString(2).split('1').length - 1;
        beam(n[a], n[b], 0, kf * (bits === 1 ? 1 : bits === 2 ? 0.6 : 0.5));
      }
    }
  }
  grid('body', BX, BV, BT, warpBody, (i, j, k) => i === 0 ? P.bumperR : i === 8 ? P.bumperF : j === 0 ? P.chassis : i <= 2 ? P.deck : i >= 6 ? P.hood : k === 0 ? P.doorL : k === 3 ? P.doorR : P.tub);
  grid('cabin', CS, CV, CT, warpCabin, () => P.cabin);
  grid('wing', WS, WV, WT, warpWing, () => P.wing);
  const nBody = part.length;

  /* Joints between coincident nodes of different parts. */
  const at = new Map();
  for (let n = 0; n < nBody; n++) { const key = [0, 1, 2].map(c => Math.round(pos[3 * n + c] * 1e5)).join(); (at.get(key) || at.set(key, []).get(key)).push(n); }
  for (const g of at.values()) for (let a = 1; a < g.length; a++) { beam(g[a], g[0], 1, 0.9); beam(g[a], g[a - 1], 1, 0.9); }
  /* Joints from a node to the nearest nodes of other parts. */
  function tie(list, ok, count, max, type, kf) {
    for (const a of list) {
      const c = []; for (let b = 0; b < nBody; b++) if (ok(b)) { const d = dist(a, b); if (d < max) c.push([d, b]); }
      c.sort((p, q) => p[0] - q[0]); c.slice(0, count).forEach(e => beam(a, e[1], type, kf));
    }
  }
  const range = pt => { const r = []; for (let n = 0; n < nBody; n++) if (part[n] === pt) r.push(n); return r; };
  tie(range(P.cabin).filter(n => pos[3 * n + 1] < 0.056), b => [P.doorL, P.doorR, P.deck, P.tub, P.hood].includes(part[b]) && pos[3 * b + 1] > 0.04, 5, 0.045, 1, 0.8);
  tie(range(P.wing), b => part[b] === P.deck, 4, 0.06, 1, 0.5);

  /* Wheels: two hub nodes on the axle and two rings of nodes. */
  [[P.wheelFL, WHEEL.xF, -1], [P.wheelFR, WHEEL.xF, 1], [P.wheelRL, WHEEL.xR, -1], [P.wheelRR, WHEEL.xR, 1]].forEach(([pt, cx, sd]) => {
    const N = WHEEL.NR, kf = PARTS[pt].kf, z = [sd * (WHEEL.z0 - 6), sd * (WHEEL.z1 + 4)];
    const hub = z.map(v => add([cx, WHEEL.yc, v], pt, 1)), ring = [[], []];
    for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; ring[s].push(add([cx + Math.cos(a) * WHEEL.ring, WHEEL.yc + Math.sin(a) * WHEEL.ring, sd * (s ? WHEEL.z1 - 1 : WHEEL.z0)], pt, WHEEL.rad)); }
    beam(hub[0], hub[1], 2, 2);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, k = (i + 2) % N;
      for (let s = 0; s < 2; s++) { beam(hub[0], ring[s][i], 2, kf); beam(hub[1], ring[s][i], 2, kf); beam(ring[s][i], ring[s][j], 2, kf); beam(ring[s][i], ring[s][k], 2, kf * 0.5); }
      beam(ring[0][i], ring[1][i], 2, kf); beam(ring[0][i], ring[1][j], 2, kf * 0.6); beam(ring[1][i], ring[0][j], 2, kf * 0.6);
    }
    tie(hub, b => part[b] === P.chassis && Math.sign(pos[3 * b + 2]) !== -sd, 8, 0.075, 1, 0.55);
    wheels.push({ part: pt, cx, sd, hub, ring });
  });
  /* Contact points in the centre of each outer face. Round tools use them. */
  const faces = new Map();
  for (const c of cells) for (const f of [[0, 2, 4, 6], [1, 3, 5, 7], [0, 1, 4, 5], [2, 3, 6, 7], [0, 1, 2, 3], [4, 5, 6, 7]]) {
    const n = f.map(q => c.n[q]), key = [0, 1, 2].map(a => Math.round(n.reduce((t, i) => t + pos[3 * i + a], 0) * 1e5)).join(); faces.set(key, faces.has(key) ? null : n);
  }
  const skin = Uint16Array.from([...faces.values()].filter(Boolean).flat());
  const cellN = Uint16Array.from(cells.flatMap(c => c.n));
  /* The beams of each cell. A cell that is torn must not push on its nodes. */
  const cellB = cells.map(c => { const own = new Set(c.n), r = []; beams.forEach((b, i) => { if (b.type === 0 && own.has(b.a) && own.has(b.b)) r.push(i); }); return r; });
  return { skin, cellB, cellN, n: part.length, pos: Float64Array.from(pos), part: Uint8Array.from(part), rad: Float64Array.from(rad), beams, cells, wheels };
}

/* ---------- Simulation ---------- */
class Sim {
  constructor(car, opt) {
    this.car = car; this.opt = Object.assign({ material: 'abs', joint: 1, temp: 20 }, opt);
    const n = car.n, nb = car.beams.length, mat = MATERIALS[this.opt.material]; this.mat = mat;
    const T = this.opt.temp - 20;
    const kT = Math.min(1.5, Math.max(0.35, 1 - mat.soft * T));
    this.duct = Math.min(1.8, Math.max(0.12, 1 + mat.cold * T * (T < 0 ? 1.3 : 0.6)));
    this.n = n; this.nb = nb;
    this.x = car.pos.slice(); this.v = new Float64Array(3 * n); this.f = new Float64Array(3 * n);
    this.m = new Float64Array(n); this.stress = new Float32Array(n); this.damage = new Float32Array(n);
    this.ba = new Uint16Array(nb); this.bb = new Uint16Array(nb); this.type = new Uint8Array(nb);
    this.k = new Float64Array(nb); this.c = new Float64Array(nb); this.L0 = new Float64Array(nb); this.L = new Float64Array(nb);
    this.Fy = new Float64Array(nb); this.ep = new Float64Array(nb); this.wear = new Float64Array(nb); this.alive = new Uint8Array(nb).fill(1); this.load = new Float64Array(nb);
    const ks = new Float64Array(n); let sum = 0;
    car.beams.forEach((b, i) => {
      this.ba[i] = b.a; this.bb[i] = b.b; this.type[i] = b.type; this.L0[i] = this.L[i] = b.L;
      const len = Math.max(b.L, 0.010), k = mat.K * kT * b.kf * Math.min(2, 0.025 / len);
      this.k[i] = k; ks[b.a] += k; ks[b.b] += k; sum += 2 * k;
      this.Fy[i] = b.type === 1 ? mat.joint * this.opt.joint * (0.6 + 0.4 * Math.min(1.3, this.duct)) * (b.L > 0.001 ? 1.5 : 1)
        : k * len * mat.ey * (0.6 + 0.4 * kT) * (b.type === 2 ? 2.2 : 1);
    });
    this.Y = this.Fy.slice(); // yield load now, with hardening
    /* Mass follows stiffness. This gives one stable time step for all nodes. */
    for (let i = 0; i < n; i++) this.m[i] = mat.mass * ks[i] / sum;
    this.h = 1.12 * Math.sqrt(mat.mass / sum);
    for (let i = 0; i < nb; i++) { const a = this.ba[i], b = this.bb[i]; this.c[i] = mat.zeta * 2 * Math.sqrt(this.k[i] * this.m[a] * this.m[b] / (this.m[a] + this.m[b])); }
    this.kc = ks.map(k => 0.25 * k);
    this.rest = new Float64Array(car.cells.length * 3); this.guard(true);
    this.kin = new Uint8Array(n);       // 1 = a grip moves this node
    this.active = new Uint8Array(n).fill(1);
    this.comp = new Int16Array(n); this.loose = false; this.dirty = false; this.age = new Float32Array(n);
    this.pairs = []; this.grab = null; this.colliders = []; this.gravity = G;
    this.t = 0; this.steps = 0; this.shock = 0; this.vc = [0, 0, 0]; this.broken = 0; this.torn = 0;
    this.chassis = []; for (let i = 0; i < n; i++) if (car.part[i] === P.chassis) this.chassis.push(i);
    this.weak = new Uint8Array(nb); this.F0 = this.frame(); this.local = this.toFrame(this.F0);
    this.sever();
  }
  /* Find which nodes are still connected to the chassis. */
  sever() {
    const n = this.n, up = new Int16Array(n); for (let i = 0; i < n; i++) up[i] = i;
    const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    for (let b = 0; b < this.nb; b++) if (this.alive[b]) { const p = find(this.ba[b]), q = find(this.bb[b]); if (p !== q) up[p] = q; }
    const cnt = {}; for (const i of this.chassis) { const r = find(i); cnt[r] = (cnt[r] || 0) + 1; }
    this.whole = this.car.cellB.map(l => { let k = 0; for (const b of l) if (!this.alive[b]) k++; return k < 3; });
    this.main = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    this.loose = false;
    for (let i = 0; i < n; i++) { const r = find(i); if (r !== this.comp[i]) { if (this.steps) this.age[i] = 0; this.comp[i] = r; } if (r !== this.main) this.loose = true; }
    const tot = new Uint16Array(PARTS.length), on = new Uint16Array(PARTS.length), jt = new Uint16Array(PARTS.length), ja = new Float32Array(PARTS.length);
    for (let i = 0; i < n; i++) { const p = this.car.part[i]; tot[p]++; if (this.comp[i] === this.main && this.active[i]) on[p]++; }
    this.broken = 0; this.torn = 0;
    for (let b = 0; b < this.nb; b++) {
      if (this.type[b] === 1) for (const e of [this.ba[b], this.bb[b]]) { const p = this.car.part[e]; jt[p]++; ja[p] += this.alive[b]; }
      if (!this.alive[b]) this.type[b] === 1 ? this.broken++ : this.torn++;
    }
    this.parts = PARTS.map((p, i) => ({ name: p.name, attached: on[i] * 2 >= tot[i], joints: ja[i] / jt[i] }));
    /* A part that has lost most of its joints hangs on weak joints. They break easily. */
    for (let b = 0; b < this.nb; b++) if (this.type[b] === 1 && this.alive[b] && !this.weak[b]) {
      const p = this.car.part[this.ba[b]], q = this.car.part[this.bb[b]];
      for (const e of [p, q]) if (e !== P.chassis && ja[e] / jt[e] < 0.5) { this.Y[b] *= 0.35; this.weak[b] = 1; break; }
    }
    this.dirty = false;
  }
  /* Keep each cell from turning inside out: push opposite faces apart when the cell is too thin. */
  guard(init) {
    const { x, f, rest } = this, N = this.car.cellN, e = this._e || (this._e = new Float64Array(9));
    for (let c = 0, o = 0; o < N.length; c += 3, o += 8) {
      if (!init && !this.whole[c / 3]) continue;
      const a = 3 * N[o], b = 3 * N[o + 1], d = 3 * N[o + 2], g = 3 * N[o + 3], p = 3 * N[o + 4], q = 3 * N[o + 5], r = 3 * N[o + 6], s = 3 * N[o + 7];
      for (let k = 0; k < 3; k++) {
        const A = x[a + k], B = x[b + k], C = x[d + k], D = x[g + k], E = x[p + k], F = x[q + k], H = x[r + k], I = x[s + k];
        e[k] = (B + D + F + I - A - C - E - H) * 0.25; e[3 + k] = (C + D + H + I - A - B - E - F) * 0.25; e[6 + k] = (E + F + H + I - A - B - C - D) * 0.25;
      }
      for (let u = 0; u < 3; u++) {
        const v = (u + 1) % 3 * 3, w = (u + 2) % 3 * 3, u3 = u * 3;
        const nx = e[v + 1] * e[w + 2] - e[v + 2] * e[w + 1], ny = e[v + 2] * e[w] - e[v] * e[w + 2], nz = e[v] * e[w + 1] - e[v + 1] * e[w];
        const dot = nx * e[u3] + ny * e[u3 + 1] + nz * e[u3 + 2], l2 = nx * nx + ny * ny + nz * nz;
        if (init) { rest[c + u] = 0.38 * dot / Math.sqrt(l2); continue; }
        if (dot > 0 && dot * dot > rest[c + u] * rest[c + u] * l2) continue;
        const l = Math.sqrt(l2); if (l < 2e-5) continue;
        const S = 0.5 * this.kc[N[o]] * Math.min(rest[c + u] - dot / l, 0.01) / l; /* equal and opposite, so that momentum is constant */
        for (let m = 0, bit = 1 << u; m < 8; m++) { const i = 3 * N[o + m], G = m & bit ? S : -S; f[i] += G * nx; f[i + 1] += G * ny; f[i + 2] += G * nz; }
      }
    }
  }
  pairList() {
    const out = [], n = this.n, x = this.x, seen = [];
    for (let i = 0; i < n; i++) if (this.active[i]) seen.push(i);
    seen.sort((a, b) => x[3 * a] - x[3 * b]);
    for (let p = 0; p < seen.length; p++) { const i = seen[p]; for (let q = p + 1; q < seen.length; q++) { const j = seen[q]; if (x[3 * j] - x[3 * i] > 0.018) break; if (this.comp[i] !== this.comp[j] && Math.abs(x[3 * i + 1] - x[3 * j + 1]) < 0.018 && Math.abs(x[3 * i + 2] - x[3 * j + 2]) < 0.018) out.push(i, j); } }
    this.pairs = out;
  }
  /* Load, yield and break for each beam. This is the hot loop: no divisions that are not necessary. */
  springs() {
    const { x, v, f, ba, bb, k, c, L, L0, Fy, Y, ep, wear, alive, type, load, nb, h } = this, eb = this.mat.eb * this.duct, hard = this.mat.hard;
    for (let b = 0; b < nb; b++) {
      if (alive[b] === 0) continue;
      const i = 3 * ba[b], j = 3 * bb[b], i1 = i + 1, i2 = i + 2, j1 = j + 1, j2 = j + 2;
      const dx = x[j] - x[i], dy = x[j1] - x[i1], dz = x[j2] - x[i2];
      const ux = v[j] - v[i], uy = v[j1] - v[i1], uz = v[j2] - v[i2];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz), rest = L[b], K = k[b], y = Y[b], t = type[b];
      let F = K * (l - rest), A = F < 0 ? -F : F, fx, fy, fz;
      if (t === 1) {
        if (A > 0.45 * y) { const r = A / y, s = r - 0.45; wear[b] += s * s * h * 0.35; if (r > 1 - wear[b]) { alive[b] = 0; this.dirty = true; continue; } }
      } else if (A > y && (F > 0 || rest > 0.45 * L0[b])) { /* yield: the rest length changes and the dent stays */
        const d = (A - y) / K; L[b] += F > 0 ? d : -d; ep[b] += d / L0[b]; F = F > 0 ? y : -y; A = y; Y[b] = Fy[b] * (1 + hard * ep[b]);
        if (ep[b] > (F > 0 ? eb : 2.6 * eb)) { alive[b] = 0; this.dirty = true; continue; }
      }
      load[b] = A;
      if (rest < 1e-5) { const C = c[b]; fx = K * dx + C * ux; fy = K * dy + C * uy; fz = K * dz + C * uz; } /* joint at one point: the spring acts in all directions */
      else { const q = 1 / (l + 1e-12), s = (F + c[b] * (ux * dx + uy * dy + uz * dz) * q) * q; fx = s * dx; fy = s * dy; fz = s * dz; }
      f[i] += fx; f[i1] += fy; f[i2] += fz; f[j] -= fx; f[j1] -= fy; f[j2] -= fz;
    }
  }
  step() {
    const { x, v, f, m, n, h } = this;
    for (let i = 0; i < n; i++) { f[3 * i] = 0; f[3 * i + 1] = -m[i] * this.gravity; f[3 * i + 2] = 0; }
    this.springs();
    this.guard(false);
    if (this.loose) {
      if (this.steps % 12 === 0) this.pairList();
      const p = this.pairs;
      for (let q = 0; q < p.length; q += 2) {
        const a = p[q], b = p[q + 1], i = 3 * a, j = 3 * b, dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const R = 0.013 * Math.min(1, Math.min(this.age[a], this.age[b]) / 0.08); if (d >= R || d < 1e-7) continue;
        const s = 0.12 * Math.min(this.kc[a], this.kc[b]) * (R - d) / d; f[i] -= s * dx; f[i + 1] -= s * dy; f[i + 2] -= s * dz; f[j] += s * dx; f[j + 1] += s * dy; f[j + 2] += s * dz;
      }
      for (let i = 0; i < n; i++) this.age[i] += h;
    }
    if (this.grab) this.pullGrab();
    if (this.extra) this.extra(this); // more forces, for example from the stunt game
    for (const c of this.colliders) this.contact(c);
    let gx = 0, gt = 0; /* load on the moving grip: force and torque about the x axis */
    for (let i = 0, q = 0; i < n; i++, q += 3) {
      if (!this.active[i]) { v[q] = v[q + 1] = v[q + 2] = 0; continue; }
      if (this.kin[i]) { if (this.kin[i] === 2) { gx -= f[q]; gt -= (x[q + 1] - this.axisY) * f[q + 2] - x[q + 2] * f[q + 1]; } continue; }
      const w = h / m[i];
      v[q] += f[q] * w; v[q + 1] += f[q + 1] * w; v[q + 2] += f[q + 2] * w;
      x[q] += v[q] * h; x[q + 1] += v[q + 1] * h; x[q + 2] += v[q + 2] * h;
    }
    this.gripF = gx; this.gripT = gt;
    for (const c of this.colliders) if (c.dynamic) {
      c.vel[0] += c.F[0] / c.mass * h; c.vel[1] += (c.F[1] / c.mass - this.gravity) * h; c.vel[2] += c.F[2] / c.mass * h;
      c.pos[0] += c.vel[0] * h; c.pos[1] += c.vel[1] * h; c.pos[2] += c.vel[2] * h;
      if (c.pos[1] < c.r) { c.pos[1] = c.r; if (c.vel[1] < 0) c.vel[1] *= -0.25; c.vel[0] *= 0.999; c.vel[2] *= 0.999; }
    }
    this.t += h; this.steps++;
    if (this.steps % 5 === 0) this.accel(5 * h);
    if (this.steps % 16 === 0) this.sample();
    if (this.dirty && this.steps % 40 === 0) this.sever();
  }
  /* Free fall with no contact: move all nodes together. They must have one speed,
   * because a long step with different speeds makes the springs unstable. */
  coast(T) {
    const V = this.vc, u = V[1] - G * T;
    for (let i = 0; i < this.n; i++) if (this.active[i]) { const q = 3 * i; this.x[q] += V[0] * T; this.x[q + 1] += V[1] * T - 0.5 * G * T * T; this.x[q + 2] += V[2] * T; this.v[q] = V[0]; this.v[q + 1] = u; this.v[q + 2] = V[2]; }
    V[1] = u; this.t += T;
  }
  lowest() { let y = 1e9; for (let i = 0; i < this.n; i++) if (this.active[i]) y = Math.min(y, this.x[3 * i + 1]); return y; }
  pullGrab() {
    const { x, v, f, mat } = this, g = this.grab, i = 3 * g.node, M = mat.mass; let fx = [0, 1, 2].map(c => 420 * M * (g.target[c] - x[i + c]) * 6 - 14 * M * v[i + c]);
      const a = Math.hypot(...fx), lim = 180; if (a > lim) fx = fx.map(q => q * lim / a);
      f[i] += fx[0]; f[i + 1] += fx[1]; f[i + 2] += fx[2]; g.force = Math.min(a, lim);
  }
  accel(dt) {
    let a = 0, b = 0, c = 0, M = 0; const { v, m } = this; for (const i of this.chassis) { a += m[i] * v[3 * i]; b += m[i] * v[3 * i + 1]; c += m[i] * v[3 * i + 2]; M += m[i]; }
    a /= M; b /= M; c /= M; const o = this.vc, g = Math.hypot(a - o[0], b - o[1] + G * dt, c - o[2]) / dt / G; this.vc = [a, b, c];
    this.shock += (g - this.shock) * Math.min(1, dt / 0.0008);
  }
  /* Copy beam load and beam damage to the nodes for the colour views. */
  sample() {
    const { load, Y, alive, ba, bb, stress, damage, ep, type, mat } = this, eb = mat.eb * this.duct * 0.6;
    for (let b = 0; b < this.nb; b++) {
      const i = ba[b], j = bb[b];
      if (!alive[b]) { damage[i] = Math.max(damage[i], 0.8); damage[j] = Math.max(damage[j], 0.8); continue; }
      const r = load[b] / Y[b]; if (r > stress[i]) stress[i] = r; if (r > stress[j]) stress[j] = r;
      const d = type[b] === 1 ? this.wear[b] : Math.min(1, ep[b] / eb); if (d > damage[i]) damage[i] = d; if (d > damage[j]) damage[j] = d;
    }
  }
  contact(c) {
    const { x, v, f, m, h, n } = this, rad = this.car.rad, kc = this.kc, mu = c.mu === undefined ? this.mat.mu : c.mu;
    const V = c.vel; let Fx = 0, Fy = 0, Fz = 0, sum = 0;
    const ca = Math.cos(c.rot || 0), sa = Math.sin(c.rot || 0);
    for (let i = 0, q = 0; i < n; i++, q += 3) {
      if (!this.active[i]) continue;
      const r = rad[i]; let nx = 0, ny = 1, nz = 0, pen;
      if (c.type === 'plane') { pen = r - x[q + 1]; if (pen <= 0) continue; }
      else {
        const dx = x[q] - c.pos[0], dy = x[q + 1] - c.pos[1], dz = x[q + 2] - c.pos[2];
        if (c.type === 'box') {
          const a = ca * dx + sa * dy, b = -sa * dx + ca * dy, H = c.half;
          const px = H[0] + r - Math.abs(a), py = H[1] + r - Math.abs(b), pz = H[2] + r - Math.abs(dz);
          if (px <= 0 || py <= 0 || pz <= 0) continue;
          if (c.top || (py <= px && py <= pz)) { pen = c.top ? H[1] + r - b : py; const s = c.top || b > 0 ? 1 : -1; nx = -sa * s; ny = ca * s; }
          else if (px <= pz) { pen = px; const s = a > 0 ? 1 : -1; nx = ca * s; ny = sa * s; }
          else { pen = pz; ny = 0; nz = dz > 0 ? 1 : -1; }
        } else if (c.type === 'cyl') { /* round bar along z */
          if (Math.abs(dz) > c.hz + r) continue; const d = Math.hypot(dx, dy); pen = c.r + r - d; if (pen <= 0) continue; nx = dx / d; ny = dy / d;
        } else { const d2 = dx * dx + dy * dy + dz * dz, R = c.r + r; if (d2 >= R * R) continue; const d = Math.sqrt(d2) || 1e-9; pen = R - d; nx = dx / d; ny = dy / d; nz = dz / d; }
      }
      const ux = v[q] - V[0], uy = v[q + 1] - V[1], uz = v[q + 2] - V[2], vn = ux * nx + uy * ny + uz * nz;
      let N = kc[i] * Math.min(pen, 0.006) - 0.25 * Math.sqrt(kc[i] * m[i]) * vn; if (N < 0) N = 0;
      const tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz, vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const T = vt > 1e-9 ? Math.min(mu * N, 0.3 * m[i] * vt / h) / vt : 0;
      const fx = N * nx - T * tx, fy = N * ny - T * ty, fz = N * nz - T * tz;
      f[q] += fx; f[q + 1] += fy; f[q + 2] += fz; Fx -= fx; Fy -= fy; Fz -= fz; sum += N;
    }
    if (c.type === 'cyl' || c.type === 'ball') {
      const S = this.car.skin;
      for (let o = 0; o < S.length; o += 4) {
        const A = S[o], B = S[o + 1], C = S[o + 2], E = S[o + 3]; if (!this.active[A]) continue;
        const a = 3 * A, b = 3 * B, d = 3 * C, e = 3 * E;
        const dx = (x[a] + x[b] + x[d] + x[e]) / 4 - c.pos[0], dy = (x[a + 1] + x[b + 1] + x[d + 1] + x[e + 1]) / 4 - c.pos[1]; let dz = (x[a + 2] + x[b + 2] + x[d + 2] + x[e + 2]) / 4 - c.pos[2];
        if (c.type === 'cyl') { if (Math.abs(dz) > c.hz) continue; dz = 0; }
        const d2 = dx * dx + dy * dy + dz * dz; if (d2 >= c.r * c.r) continue;
        const l = Math.sqrt(d2) || 1e-9, nx = dx / l, ny = dy / l, nz = dz / l;
        const vn = ((v[a] + v[b] + v[d] + v[e]) / 4 - V[0]) * nx + ((v[a + 1] + v[b + 1] + v[d + 1] + v[e + 1]) / 4 - V[1]) * ny + ((v[a + 2] + v[b + 2] + v[d + 2] + v[e + 2]) / 4 - V[2]) * nz;
        const K = Math.min(kc[A], kc[B], kc[C], kc[E]); let N = 2 * K * Math.min(c.r - l, 0.006) - 0.5 * Math.sqrt(K * m[A]) * vn; if (N < 0) continue;
        for (const q of [a, b, d, e]) { f[q] += N * nx / 4; f[q + 1] += N * ny / 4; f[q + 2] += N * nz / 4; }
        Fx -= N * nx; Fy -= N * ny; Fz -= N * nz; sum += N;
      }
    }
    c.F[0] = Fx; c.F[1] = Fy; c.F[2] = Fz; c.load = sum;
  }
  /* Frame of the chassis: origin and axes. */
  frame() {
    const { x } = this, r = this.car.pos, o = [0, 0, 0], ro = [0, 0, 0], X = [0, 0, 0], Z = [0, 0, 0], N = this.chassis.length;
    for (const i of this.chassis) for (let c = 0; c < 3; c++) { o[c] += x[3 * i + c] / N; ro[c] += r[3 * i + c] / N; }
    for (const i of this.chassis) for (let c = 0; c < 3; c++) { X[c] += (r[3 * i] - ro[0]) * (x[3 * i + c] - o[c]); Z[c] += (r[3 * i + 2] - ro[2]) * (x[3 * i + c] - o[c]); }
    const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(q => q / l); }, a = nrm(X), d = a[0] * Z[0] + a[1] * Z[1] + a[2] * Z[2];
    const c = nrm(Z.map((q, i) => q - d * a[i])), b = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]];
    return { o, ro, X: a, Y: b, Z: c };
  }
  /* Node positions in the frame of the chassis. */
  toFrame(F) {
    const { x, n } = this, out = new Float64Array(3 * n), A = [F.X, F.Y, F.Z], o = F.o;
    for (let i = 0; i < n; i++) { const a = x[3 * i] - o[0], b = x[3 * i + 1] - o[1], c = x[3 * i + 2] - o[2]; for (let k = 0; k < 3; k++) out[3 * i + k] = A[k][0] * a + A[k][1] * b + A[k][2] * c; }
    return out;
  }
  /* Largest change of shape (mm) of the attached body. */
  dent() {
    const q = this.toFrame(this.frame()), r = this.local; let max = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.car.part[i] >= P.wheelFL || this.comp[i] !== this.main) continue;
      const e = Math.hypot(q[3 * i] - r[3 * i], q[3 * i + 1] - r[3 * i + 1], q[3 * i + 2] - r[3 * i + 2]); if (e > max) max = e;
    }
    return max * 1000;
  }
  /* Put the car in a start position. R = rotation rows, y = height of the lowest point. */
  pose(R, at, y) {
    const F0 = this.F0, l = this.toFrame(this.frame()), { x, v } = this; this.sever();
    let low = 1e9;
    for (let i = 0; i < this.n; i++) {
      const q = 3 * i; if (this.comp[i] !== this.main) this.active[i] = 0;
      const p = [0, 1, 2].map(c => F0.X[c] * l[q] + F0.Y[c] * l[q + 1] + F0.Z[c] * l[q + 2] + F0.o[c] - (c === 1 ? 0.035 : 0));
      for (let c = 0; c < 3; c++) { x[q + c] = R[c][0] * p[0] + R[c][1] * p[1] + R[c][2] * p[2]; v[q + c] = 0; }
      if (this.active[i]) low = Math.min(low, x[q + 1] - this.car.rad[i]);
    }
    for (let i = 0; i < this.n; i++) { x[3 * i] += at[0]; x[3 * i + 1] += y - low; x[3 * i + 2] += at[1]; if (!this.active[i]) x[3 * i + 1] = -5; }
    this.vc = [0, 0, 0]; this.shock = 0; this.stress.fill(0); this.kin.fill(0); this.sever();
  }
  /* Give the car a forward speed. The wheels turn at the correct rate. */
  launch(s) {
    for (let i = 0; i < 3 * this.n; i += 3) this.v[i] = s;
    for (const w of this.car.wheels) { const y0 = this.x[3 * w.hub[0] + 1], x0 = this.x[3 * w.hub[0]], om = s / (WHEEL.R / 1000); for (const r of w.ring) for (const i of r) { this.v[3 * i] += om * (this.x[3 * i + 1] - y0); this.v[3 * i + 1] -= om * (this.x[3 * i] - x0); } }
    this.vc = [s, 0, 0];
  }
  energy() { let e = 0; for (let i = 0; i < this.n; i++) if (this.active[i]) { const q = 3 * i; e += 0.5 * this.m[i] * (this.v[q] ** 2 + this.v[q + 1] ** 2 + this.v[q + 2] ** 2); } return e; }
  center() { let a = 0, b = 0, c = 0, M = 0; for (const i of this.chassis) { a += this.x[3 * i]; b += this.x[3 * i + 1]; c += this.x[3 * i + 2]; M++; } return [a / M, b / M, c / M]; }
}

/* ---------- The nine tests ---------- */
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const rotX = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const rotZ = a => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
const mul = (A, B) => A.map(r => [0, 1, 2].map(c => r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]));
const D = Math.PI / 180;
const ATT = { wheels: I3, nose: rotZ(-90 * D), tail: rotZ(90 * D), roof: rotX(180 * D), side: rotX(90 * D), corner: mul(rotZ(-48 * D), rotX(32 * D)) };
const ground = () => ({ type: 'plane', pos: [0, 0, 0], vel: [0, 0, 0], F: [0, 0, 0], load: 0, look: 'floor' });
const box = (pos, half, o) => Object.assign({ type: 'box', pos, half, vel: [0, 0, 0], F: [0, 0, 0], load: 0, look: 'steel' }, o);
const bar = (pos, r, hz, o) => Object.assign({ type: 'cyl', pos, r, hz, vel: [0, 0, 0], F: [0, 0, 0], load: 0, look: 'steel' }, o);
const sel = (id, label, options, value) => ({ id, label, options, value });
const num = (id, label, min, max, step, value, unit) => ({ id, label, min, max, step, value, unit });

/* A slow test: move the tool, hold, go back. The tool stops at the load limit. */
function stroke(o) {
  let phase = 'load', hold = 0, d = 0, tare = 0;
  return (s, h) => {
    const f = o.load(s); let u = 0; tare += (f - tare) * Math.min(1, h / 0.002);
    if (phase === 'load') { u = o.speed; if (d >= o.max || tare >= o.limit) { phase = 'hold'; o.stop = tare >= o.limit ? 'limit' : 'end'; } }
    else if (phase === 'hold') { hold += h; if (hold > 0.35) phase = 'back'; }
    else if (phase === 'back') { u = -Math.max(o.speed * 2, o.speed); if (d <= (o.rest || 0)) { phase = 'free'; hold = 0; if (o.release) o.release(s); } }
    else { hold += h; if (hold > 0.45) o.done = true; }
    d += u * h; o.d = d; o.phase = phase; o.move(s, d, u, h);
  };
}
const TESTS = [
  { id: 'drop', name: 'Drop', say: 'The car falls on a steel floor.', load: 'Floor load', params: [num('height', 'Drop height', 0.2, 5, 0.1, 1.5, 'm'), sel('att', 'Part that hits first', [['corner', 'Front corner'], ['wheels', 'Wheels'], ['nose', 'Nose'], ['tail', 'Tail'], ['roof', 'Roof'], ['side', 'Side']], 'corner')],
    setup(s, p) { const g = ground(); s.colliders = [g]; s.pose(ATT[p.att], [0, 0], p.height); return { impact: true, coast: true, load: () => g.load, limit: 4 }; } },
  { id: 'crash', name: 'Wall crash', say: 'The car hits a rigid wall.', load: 'Wall load', params: [num('speed', 'Crash speed', 1, 20, 0.5, 7, 'm/s'), num('over', 'Wall contact width', 20, 100, 5, 100, '%')],
    setup(s, p) { const g = ground(), hz = 0.055 * p.over / 100, w = box([0.21, 0.08, 0.055 - hz], [0.05, 0.08, p.over === 100 ? 0.16 : hz], { look: 'wall' }); if (p.over === 100) w.pos[2] = 0; s.colliders = [g, w]; s.pose(I3, [-0.18, 0], 0); s.launch(p.speed); return { impact: true, load: () => w.load, limit: 4 }; } },
  { id: 'press', name: 'Press', say: 'A steel tool pushes down on the roof.', load: 'Press load', xy: 'Tool travel', params: [num('force', 'Load limit', 100, 6000, 100, 2000, 'N'), num('speed', 'Tool speed', 20, 200, 10, 80, 'mm/s'), sel('tool', 'Tool shape', [['plate', 'Flat plate'], ['bar', 'Round bar']], 'plate')],
    setup(s, p) {
      const g = ground(); s.pose(I3, [0, 0], 0); let top = 0; for (let i = 0; i < s.n; i++) if (s.active[i]) top = Math.max(top, s.x[3 * i + 1]); const plate = p.tool === 'plate', y0 = top + 0.006;
      const t = plate ? box([0, y0 + 0.012, 0], [0.15, 0.012, 0.08], { ram: 1 }) : bar([-0.014, y0 + 0.012, 0], 0.012, 0.075, { ram: 1 }); const stop = x => box([x, 0.007, 0], [0.005, 0.007, 0.07], { look: 'dark', mu: 0.6 }); s.colliders = [g, t, stop(0.0965), stop(-0.0945)];
      const o = { load: () => t.load, limit: p.force, speed: p.speed / 1000, max: y0 - 0.014, move: (s, d, u) => { t.vel[1] = -u; t.pos[1] = y0 + 0.012 - d; } }; o.run = stroke(o); return o; } },
  { id: 'weight', name: 'Weight drop', say: 'A steel ball falls on the car.', load: 'Ball load', params: [num('mass', 'Ball mass', 0.1, 5, 0.1, 1.5, 'kg'), num('height', 'Ball height', 0.1, 3, 0.1, 1, 'm'), sel('spot', 'Target', [['roof', 'Roof'], ['hood', 'Hood'], ['deck', 'Rear deck']], 'roof')],
    setup(s, p) { const g = ground(), r = 0.0315 * Math.cbrt(p.mass); s.pose(I3, [0, 0], 0); const b = { type: 'ball', dynamic: true, r, mass: p.mass, pos: [{ roof: -0.014, hood: 0.072, deck: -0.08 }[p.spot], 0.08 + p.height + r, 0.004], vel: [0, 0, 0], F: [0, 0, 0], load: 0, look: 'steel' }; s.colliders = [g, b]; return { impact: true, load: () => b.load, limit: 4, watch: b }; } },
  { id: 'bend', name: 'Bend', say: 'Two bars hold the ends. A ram pushes up on the chassis.', load: 'Ram load', xy: 'Ram travel', params: [num('force', 'Load limit', 50, 4000, 50, 1200, 'N'), num('travel', 'Ram travel limit', 5, 70, 1, 40, 'mm'), num('speed', 'Ram speed', 20, 200, 10, 60, 'mm/s')],
    setup(s, p) {
      s.pose(I3, [0, 0], 0.09); const off = 0.09; const y = off + 0.0135;
      const ram = box([-0.012, y - 0.032, 0], [0.012, 0.03, 0.04], { ram: 2 }), a = bar([0.080, off + 0.0525 + 0.0115, 0], 0.010, 0.07, { post: 1 }), b = bar([-0.079, off + 0.054 + 0.0115, 0], 0.010, 0.07, { post: 1 }); s.colliders = [ground(), ram, a, b];
      const o = { load: () => ram.load, limit: p.force, speed: p.speed / 1000, max: p.travel / 1000 + 0.004, move: (s, d, u) => { ram.vel[1] = u; ram.pos[1] = y - 0.032 + d; } }; o.run = stroke(o); return o; } },
  { id: 'twist', name: 'Twist', say: 'One grip holds the tail. The other grip turns the nose.', load: 'Torque', unit: 'N·m', xy: 'Angle', xu: '°', params: [num('angle', 'Turn angle', 5, 180, 5, 60, '°'), num('speed', 'Turn speed', 20, 240, 10, 90, '°/s')], setup(s, p) { return grips(s, p, true); } },
  { id: 'pull', name: 'Pull', say: 'Two grips pull the nose and the tail apart.', load: 'Pull load', xy: 'Grip travel', params: [num('dist', 'Pull distance', 2, 120, 1, 40, 'mm'), num('speed', 'Pull speed', 10, 200, 10, 60, 'mm/s')], setup(s, p) { return grips(s, p, false); } },
  { id: 'shake', name: 'Shake', say: 'The car is in a clear box. A table shakes the box up and down.', load: 'Table load', params: [num('freq', 'Frequency', 4, 60, 1, 15, 'Hz'), num('amp', 'Table movement', 1, 15, 0.5, 4, 'mm'), num('time', 'Test time', 1, 10, 1, 3, 's')],
    setup(s, p) {
      const y = 0.06, t = box([0, y - 0.01, 0], [0.17, 0.01, 0.1], { ram: 3, look: 'table' }), rails = [[0.166, 0.055, 0, 0.004, 0.055, 0.1], [-0.166, 0.055, 0, 0.004, 0.055, 0.1], [0, 0.055, 0.096, 0.162, 0.055, 0.004], [0, 0.055, -0.096, 0.162, 0.055, 0.004], [0, 0.114, 0, 0.17, 0.004, 0.1]].map(r => box([r[0], y + r[1], r[2]], [r[3], r[4], r[5]], { look: 'clear', up: r[1] }));
      s.pose(I3, [0, 0], y); s.colliders = [ground(), t, ...rails]; const w = 2 * Math.PI * p.freq, o = { load: () => t.load, limit: 1e9, t: 0 };
      o.run = (s, h) => { o.t += h; const on = o.t < p.time, ramp = Math.min(1, o.t / 0.2) * (on ? 1 : Math.max(0, 1 - (o.t - p.time) / 0.1)), a = p.amp / 1000 * ramp, d = a * Math.sin(w * o.t), u = a * w * Math.cos(w * o.t); t.pos[1] = y - 0.01 + d; t.vel[1] = u; rails.forEach(r => { r.pos[1] = y + r.up + d; r.vel[1] = u; }); if (o.t > p.time + 0.5) o.done = true; }; return o; } },
  { id: 'jump', name: 'Ramp jump', say: 'The car drives up a ramp, jumps and lands.', load: 'Ground load', params: [num('speed', 'Start speed', 2, 10, 0.5, 5, 'm/s'), num('angle', 'Ramp angle', 10, 45, 1, 24, '°')],
    setup(s, p) { const g = ground(), a = p.angle * D, L = 0.2, r = box([0.2 + Math.cos(a) * L + Math.sin(a) * 0.1, Math.sin(a) * L - Math.cos(a) * 0.1, 0], [L, 0.1, 0.09], { rot: a, look: 'ramp', top: true }); s.colliders = [g, r]; s.pose(I3, [-0.12, 0], 0); s.launch(p.speed); return { impact: true, jump: true, load: () => g.load + r.load, limit: 4, landX: 0.2 + Math.cos(a) * L * 2 }; } },
];
function grips(s, p, twist) {
  const off = 0.10; s.pose(I3, [0, 0], off); s.colliders = [ground()]; const r = s.car.pos, x0 = s.x.slice(), moved = [], y = off + 0.033; s.axisY = y;
  for (let i = 0; i < s.n; i++) if (s.car.part[i] < P.cabin && s.active[i]) { if (r[3 * i] > 0.064) { s.kin[i] = 2; moved.push(i); } else if (r[3 * i] < -0.064) s.kin[i] = 1; }
  const max = twist ? p.angle * D : p.dist / 1000, speed = twist ? p.speed * D : p.speed / 1000, F = { tw: 0, dx: 0 };
  const o = { grips: F, y, limit: 1e9, max, speed, rest: 0, load: s => Math.abs(twist ? s.gripT : s.gripF),
    move(s, d) { if (o.free) return; F.tw = twist ? d : 0; F.dx = twist ? 0 : d; const c = Math.cos(F.tw), n = Math.sin(F.tw); for (const i of moved) { const q = 3 * i, a = x0[q + 1] - y, b = x0[q + 2]; s.x[q] = x0[q] + F.dx; s.x[q + 1] = y + c * a - n * b; s.x[q + 2] = n * a + c * b; } },
    release(s) { o.free = true; s.kin.fill(0); } };
  /* Do not force the car back to its first shape: let go of it after the hold. */
  o.run = stroke(o); const run = o.run; o.run = (s, h) => { run(s, h); if (o.phase === 'back' && !o.free) o.release(s); if (o.free && o.phase === 'back') { o.freeT = (o.freeT || 0) + h; if (o.freeT > 0.6) o.done = true; } };
  return o;
}

root.Lab = { MATERIALS, PARTS, P, TESTS, WHEEL, BX, BV, BT, CS, CV, CT, WS, WV, WT, warpBody, warpCabin, warpWing, buildCar, Sim, G };
})(typeof window === 'undefined' ? globalThis : window);
