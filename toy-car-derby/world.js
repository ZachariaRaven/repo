/* Toy car derby: loads the solver and gives it the car from the test lab (20 times larger). */
(function (root) {
'use strict';
const SC = 20, NC = 5, MN = 400, MB = 2600, MJ = 900, MF = 330, MS = 24, H = 1 / 480, R0 = 0.38;
/* The materials of the lab, for the new solver: yield, hardening, joint strength, softness of the elastic part. */
const MATERIALS = {
  plastic: { name: 'Plastic', y: 1.0, hard: 0.55, joint: 0.8, soft: 1.5 },
  rubber: { name: 'Rubber', y: 9, hard: 0.1, joint: 2.2, soft: 6 },
  zinc: { name: 'Zinc', y: 0.8, hard: 0.92, joint: 0.55, soft: 0.5 },
  wood: { name: 'Wood', y: 2.4, hard: 0.3, joint: 0.45, soft: 0.5 },
};
class World {
  constructor(exports, car) {
    this.w = exports; const f = (i, n) => new Float32Array(exports.memory.buffer, exports.ptr(i), n), u8 = (i, n) => new Uint8Array(exports.memory.buffer, exports.ptr(i), n), u16 = (i, n) => new Uint16Array(exports.memory.buffer, exports.ptr(i), n);
    const cnt = new Int32Array(exports.memory.buffer, exports.ptr(0), 8), P = root.Lab.P, nb = car.part.indexOf(P.wheelFL); this.nBody = nb;
    /* nodes: the body, and two nodes for the axle of each wheel */
    const map = new Map(), pos = [], part = []; for (let i = 0; i < nb; i++) { map.set(i, i); pos.push(car.pos[3 * i], car.pos[3 * i + 1], car.pos[3 * i + 2]); part.push(car.part[i]); }
    for (const w of car.wheels) for (const h of w.hub) { map.set(h, part.length); pos.push(car.pos[3 * h], car.pos[3 * h + 1], car.pos[3 * h + 2]); part.push(w.part); }
    const n = part.length, W = f(1, MN), M = f(2, MN), Rd = f(3, MN), RX = f(4, MN * 4), Pt = u8(5, MN); this.n = n; this.part = Pt; this.rest = RX;
    for (let i = 0; i < n; i++) { const hub = i >= nb; M[i] = hub ? 13 : part[i] === P.chassis ? 6.5 : part[i] === P.cabin ? 2 : 2.4; W[i] = 1 / M[i]; Rd[i] = hub ? R0 : 0.02; Pt[i] = part[i]; for (let k = 0; k < 3; k++) RX[4 * i + k] = pos[3 * i + k] * SC; }
    const yieldOf = { [P.chassis]: 2.6, [P.cabin]: 1.2, [P.tub]: 1.5, [P.bumperF]: 0.7, [P.bumperR]: 0.7, [P.hood]: 0.8, [P.deck]: 0.85, [P.doorL]: 0.8, [P.doorR]: 0.8, [P.wing]: 0.8 };
    const Ba = u16(6, MB), Bb = u16(7, MB), B0 = f(8, MB), By = f(9, MB), Bc = f(10, MB), Ja = u16(11, MJ), Jb = u16(12, MJ), J0 = f(13, MJ), Js = f(14, MJ), Jc = f(15, MJ); let nB = 0, nJ = 0; this.link = new Map();
    for (const b of car.beams) { const a = map.get(b.a), c = map.get(b.b); if (a === undefined || c === undefined) continue;
      if (b.type === 1) { const wh = part[a] >= P.wheelFL || part[c] >= P.wheelFL; Ja[nJ] = a; Jb[nJ] = c; J0[nJ] = b.L * SC; Js[nJ] = wh ? 0.3 : 0.028; Jc[nJ] = wh ? 0.12 : 0.02; const k = Math.min(part[a], part[c]) * 16 + Math.max(part[a], part[c]); (this.link.get(k) || this.link.set(k, []).get(k)).push(nJ); nJ++; }
      else { Ba[nB] = a; Bb[nB] = c; B0[nB] = b.L * SC; const y = b.type === 2 ? 99 : yieldOf[part[a]]; By[nB] = 0.011 * y * Math.min(0.8, b.L * SC); Bc[nB] = 0.04 / b.kf; nB++; } }
    const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], at = i => [RX[4 * i], RX[4 * i + 1], RX[4 * i + 2]], mean = l => [0, 1, 2].map(k => l.reduce((s, i) => s + RX[4 * i + k], 0) / l.length);
    const faces = new Map(), Qn = u16(18, 800), Qv = f(19, 100); car.cells.forEach((c, i) => { const E = [0, 1, 2].map(u => [0, 1, 2].map(k => c.n.reduce((s, q, j) => s + (j >> u & 1 ? 1 : -1) * RX[4 * q + k], 0) / 4)), x = cr(E[1], E[2]); Qv[i] = E[0][0] * x[0] + E[0][1] * x[1] + E[0][2] * x[2]; c.n.forEach((q, j) => { Qn[8 * i + j] = q; });
      for (const s of [[0, 2, 4, 6], [1, 3, 5, 7], [0, 1, 4, 5], [2, 3, 6, 7], [0, 1, 2, 3], [4, 5, 6, 7]]) { const l = s.map(q => c.n[q]), key = mean(l).map(v => Math.round(v * 1e3)).join(); faces.set(key, faces.has(key) ? null : { l, c: mean(c.n) }); } });
    const Fn = u16(16, MF * 4), Fs = f(17, MF); let nF = 0; for (const q of faces.values()) if (q) { const [a, b, c, d] = q.l.map(at), e1 = [0, 1, 2].map(k => b[k] + d[k] - a[k] - c[k]), e2 = [0, 1, 2].map(k => c[k] + d[k] - a[k] - b[k]), m = cr(e1, e2), o = mean(q.l); q.l.forEach((v, j) => { Fn[4 * nF + j] = v; }); Fs[nF++] = m[0] * (o[0] - q.c[0]) + m[1] * (o[1] - q.c[1]) + m[2] * (o[2] - q.c[2]) > 0 ? 1 : -1; }
    cnt.set([n, nB, nJ, nF, car.cells.length, nb]); this.count = { n, nB, nJ, nF, cells: car.cells.length };
    this.X = f(20, NC * MN * 4); this.V = f(21, NC * MN * 4); this.JH = f(23, NC * MJ); this.On = u8(24, NC * 16); this.Frz = u8(25, NC * 16); this.C = f(26, NC * 32); this.In = f(27, NC * 8); this.Hit = f(28, NC * (8 + MS) * 5); this.S = f(29, MS * 16); this.Par = f(30, 32);
    this.Par.set([0, 3.3, 1, 0.9, 1, 34, 26, 16, 10.5, 0.5]); this.loose = new Float32Array(NC * 16);
  }
  material(k) { const m = MATERIALS[k]; this.Par[2] = m.y; this.Par[3] = m.hard; this.Par[4] = m.joint; this.Par[9] = m.soft; }
  height(x, z) { return this.w.height(x, z); }
  place(c, x, z, a) { this.w.place(c, x, z, Math.cos(a), Math.sin(a)); this.loose.fill(0, c * 16, c * 16 + 16); }
  /* A part stays with the car while a sufficient number of its joints hold. Returns the parts that came off. */
  parts(c, dt) {
    const P = root.Lab.P, off = [], good = Array.from({ length: 14 }, () => []), J = this.JH, o = c * MJ;
    for (const [k, l] of this.link) { let n = 0; for (const j of l) if (J[o + j] > 0) n++; const a = k >> 4, b = k & 15; if (n && n < l.length * 0.3) { for (const j of l) J[o + j] = 0; n = 0; } if (n) { good[a].push(b); good[b].push(a); } }
    const seen = new Set([P.chassis]), q = [P.chassis]; while (q.length) for (const b of good[q.pop()]) if (!seen.has(b)) { seen.add(b); q.push(b); }
    for (let p = 1; p < 14; p++) { const i = c * 16 + p; if (this.On[i] && !seen.has(p)) { this.On[i] = 0; off.push(p); } if (!this.On[i] && !this.Frz[i]) { this.loose[i] += dt; if (this.loose[i] > 9) this.Frz[i] = 1; } } return off;
  }
}
World.SC = SC; World.H = H; World.NC = NC; World.MN = MN; World.MS = MS;
root.Derby = { World, MATERIALS };
})(typeof window === 'undefined' ? globalThis : window);
