/* Toy car lab: the visible car.
 * Each surface point follows eight lattice nodes, so the skin bends, dents and tears with the physics.
 * Windows, lamps, stripes and wheel arches are cut into the mesh as exact shapes. */
(function (root) {
'use strict';
const L = root.Lab, { P, WHEEL } = L;
/* finishes: 0 gloss paint, 1 glass, 2 matt plastic, 3 metal, 4 rubber */
const COLORS = { paint: '#1746d1', trim: '#ffffff', dark: '#17181c', raw: '#5b6bb0', glass: '#0b1016', lamp: '#fff6d8', red: '#d3121a', steel: '#c9ced6', tyre: '#1b1b1d', inner: '#0c0c0e', rim: '#f2f3f5', seam: '#0a1c5c', liner: '#141416', orange: '#ff8a1f' };
const CID = Object.keys(COLORS);
const rr = (x, y, hx, hy, r) => { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
const seg = (x, y, a, b, c, d) => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v))); return Math.hypot(x - a - u * t, y - b - v * t); };

/* Door numbers as lines, in millimetres. */
const DIGIT = { 7: [[-4.5, 40, 4.5, 40], [4.5, 40, -1.5, 28]], 1: [[-2.8, 37.4, 0.6, 40], [0.6, 40, 0.6, 28]], 3: [[-4, 40, 4, 40], [4, 40, 4, 28], [4, 28, -4, 28], [-2, 34, 4, 34]], 5: [[4, 40, -4, 40], [-4, 40, -4, 34], [-4, 34, 4, 34], [4, 34, 4, 28], [4, 28, -4, 28]], 9: [[4, 34, -4, 34], [-4, 34, -4, 40], [-4, 40, 4, 40], [4, 40, 4, 28], [4, 28, -3.5, 28]] };
/* q = mesh quality: 1 is full. The games use less on a phone. opt.num = door number, opt.roofNum = the number is also on the roof. */
function buildSkin(car, q = 1, opt = {}) {
  const lines = DIGIT[opt.num || 7], digit = (x, y) => { let m = 1e9; for (const l of lines) m = Math.min(m, seg(x, y, l[0], l[1], l[2], l[3])); return m - 1.35; };
  const rest = i => [car.pos[3 * i] * 1000, car.pos[3 * i + 1] * 1000, car.pos[3 * i + 2] * 1000];
  const cells = car.cells.map(c => {
    const n = c.n.map(rest), o = [0, 1, 2].map(a => n.reduce((s, q) => s + q[a], 0) / 8);
    const E = [0, 1, 2].map(u => [0, 1, 2].map(a => n.reduce((s, q, i) => s + (i >> u & 1 ? q[a] : -q[a]), 0) / 4));
    const [a, b, d] = E, cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], bc = cr(b, d), det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2];
    const inv = [bc, cr(d, a), cr(a, b)].map(r => r.map(q => q / det));
    return Object.assign({ rest: n, o, inv }, c);
  });
  const find = new Map(cells.map(c => [c.grid + c.i + ',' + c.j + ',' + c.k, c]));
  const affine = (c, r, w) => { for (let u = 0; u < 3; u++) { const g = (c.inv[u][0] * r[0] + c.inv[u][1] * r[1] + c.inv[u][2] * r[2]) / 4; for (let i = 0; i < 8; i++) w[i] += i >> u & 1 ? g : -g; } return w; };
  const bindFree = (c, p) => affine(c, p.map((q, a) => q - c.o[a]), new Array(8).fill(0.125));
  const bindCell = (c, p, l) => {
    const w = [], s = [0, 0, 0];
    for (let i = 0; i < 8; i++) { w[i] = (i & 1 ? l[0] : 1 - l[0]) * (i & 2 ? l[1] : 1 - l[1]) * (i & 4 ? l[2] : 1 - l[2]); for (let a = 0; a < 3; a++) s[a] += w[i] * c.rest[i][a]; }
    return affine(c, p.map((q, a) => q - s[a]), w);
  };

  const pts = [], pIdx = new Map(), W = [], N = [], verts = [], vIdx = new Map(), tris = [[], [], [], [], []];
  function point(key, p, nodes, w) { const k = key + '|' + p.map(q => Math.round(q * 50)).join(); let id = pIdx.get(k); if (id === undefined) { id = pts.length; pIdx.set(k, id); pts.push(p); N.push(nodes); W.push(w); } return id; }
  function vert(id, col) { const k = id * 32 + col; let v = vIdx.get(k); if (v === undefined) { v = verts.length; vIdx.set(k, v); verts.push([id, col]); } return v; }
  const mix = (a, b, t) => ({ p: a.p.map((q, i) => q + (b.p[i] - q) * t), w: a.w.map((q, i) => q + (b.w[i] - q) * t) });
  /* Cut a list of triangles with a signed function. Returns [inside, outside]. */
  function cut(list, fn) {
    const I = [], O = [];
    for (const T of list) {
      const d = T.map(v => fn(v.p)), s = d.map(q => q < 0), n = s.filter(Boolean).length;
      if (n === 3) { I.push(T); continue; } if (n === 0) { O.push(T); continue; }
      const odd = s.findIndex((q, i) => q !== s[(i + 1) % 3] && q !== s[(i + 2) % 3]), a = T[odd], b = T[(odd + 1) % 3], c = T[(odd + 2) % 3];
      const root = (u, v) => { let lo = 0, hi = 1; const f0 = fn(u.p) < 0; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if ((fn(mix(u, v, m).p) < 0) === f0) lo = m; else hi = m; } return mix(u, v, (lo + hi) / 2); };
      const ab = root(a, b), ac = root(a, c); (s[odd] ? I : O).push([a, ab, ac]); (s[odd] ? O : I).push([ab, b, c], [ab, c, ac]);
    }
    return [I, O];
  }
  function emit(list, key, nodes, col, fin) { const c = CID.indexOf(col); for (const T of list) { const v = T.map(q => vert(point(key, q.p, nodes, q.w), c)); if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) tris[fin].push(v); } }

  /* Paint plan. "in" is a list of functions: a point is in the region when all are negative. */
  const hz = y => 45.5 - 10.5 * (y - 48.5) / 29, sx = (x, y) => { const v = (y - 48.5) / 29, a = -70 + 30 * v, b = 47 - 38 * v; return ((x - a) / (b - a) - 0.5) * 86; };
  const side = f => f.axis === 2 && f.out, front = f => f.axis === 0 && f.s === 1, rear = f => f.axis === 0 && f.s === 0, top = f => f.axis === 1 && f.s === 1;
  const body = c => c.grid === 'body', cab = c => c.grid === 'cabin';
  const R = [];
  const reg = (when, col, fin, ...fns) => R.push({ when, col, fin, fns });
  reg((c, f) => c.grid === 'wing', 'trim', 0, () => -1);
  reg((c, f) => c.grid === 'wing' && top(f), 'red', 0, p => Math.abs(p[2]) - 12);
  reg((c, f) => body(c) && f.axis === 1 && f.s === 0, 'dark', 2, () => -1);
  reg((c, f) => cab(c) && front(f), 'glass', 1, p => rr(p[2] * 40 / hz(p[1]), p[1] - 61.8, 34.5, 10.2, 4));
  reg((c, f) => cab(c) && rear(f), 'glass', 1, p => rr(p[2] * 40 / hz(p[1]), p[1] - 62.2, 32.5, 8.8, 4));
  reg((c, f) => cab(c) && side(f), 'glass', 1, p => rr(sx(p[0], p[1]) - 16.5, p[1] - 62, 19, 9, 3));
  reg((c, f) => cab(c) && side(f), 'glass', 1, p => rr(sx(p[0], p[1]) + 20, p[1] - 62, 14, 9, 3));
  const stripe = (c, f) => (top(f) && !(opt.roofNum && cab(c))) || (body(c) && (front(f) || rear(f)));
  const roof = (c, f) => cab(c) && top(f);
  reg((c, f) => !(c.grid === 'wing') && stripe(c, f), 'trim', 0, p => p[2] - 9, p => -9 - p[2]);
  for (const s of [-1, 1]) reg((c, f) => !(c.grid === 'wing') && stripe(c, f), 'trim', 0, p => p[2] - s * 12.5 - 1.2, p => s * 12.5 - 1.2 - p[2]);
  if (opt.roofNum) { const k = 1.75; reg(roof, 'trim', 0, p => Math.hypot(p[0] + 15.5, p[2]) - 17.5); reg(roof, 'dark', 0, p => digit(p[2] / k, (p[0] + 15.5) / k + 34)); }
  else for (const s of [-1, 1]) { /* crash test marks on the roof */
    reg(roof, 'trim', 0, p => Math.hypot(p[0] + 15.5, p[2] - s * 23) - 6.6);
    reg(roof, 'dark', 0, p => Math.hypot(p[0] + 15.5, p[2] - s * 23) - 6, p => (p[0] + 15.5), p => (p[2] - s * 23));
    reg(roof, 'dark', 0, p => Math.hypot(p[0] + 15.5, p[2] - s * 23) - 6, p => -(p[0] + 15.5), p => -(p[2] - s * 23));
  }
  reg((c, f) => body(c) && side(f), 'trim', 0, p => Math.hypot(p[0], p[1] - 34) - 11.5);
  reg((c, f) => body(c) && side(f) && f.s === 1, 'dark', 0, p => digit(p[0], p[1]));
  reg((c, f) => body(c) && side(f) && f.s === 0, 'dark', 0, p => digit(-p[0], p[1]));
  for (const x of [-40, 40]) reg((c, f) => body(c) && side(f), 'seam', 2, p => p[0] - x - 0.45, p => x - 0.45 - p[0]);
  for (const x of [-92, 92]) reg((c, f) => body(c) && (side(f) || top(f)), 'seam', 2, p => p[0] - x - 0.4, p => x - 0.4 - p[0]);
  reg((c, f) => body(c) && top(f), 'seam', 2, p => p[0] - 47.6, p => 46.8 - p[0]);
  reg((c, f) => body(c) && f.axis !== 1, 'dark', 2, p => p[1] - 20.5);
  reg((c, f) => body(c) && front(f), 'dark', 2, p => rr(p[2], p[1] - 27.5, 20, 3.6, 2.5));
  for (const s of [-1, 1]) {
    reg((c, f) => body(c) && c.i === 8 && f.out, 'dark', 1, p => rr(p[2] - s * 34, (p[1] - 30.5) - 0.08 * (Math.abs(p[2]) - 34), 11, 5.4, 4.6), p => 100 - p[0]);
    reg((c, f) => body(c) && c.i === 8 && f.out, 'lamp', 1, p => rr(p[2] - s * 34, (p[1] - 30.5) - 0.08 * (Math.abs(p[2]) - 34), 9.8, 4.3, 3.8), p => 100 - p[0]);
    reg((c, f) => body(c) && c.i === 0 && f.out, 'red', 1, p => rr(p[2] - s * 32, p[1] - 37, 12, 3.4, 2), p => p[0] + 104);
    reg((c, f) => body(c) && c.i === 0 && f.out, 'orange', 1, p => rr(p[2] - s * 41, p[1] - 37, 3, 3.4, 1), p => p[0] + 104);
  }
  reg((c, f) => body(c) && rear(f), 'trim', 2, p => rr(p[2], p[1] - 29, 13, 4, 1));

  const wheelsX = [WHEEL.xF, WHEEL.xR], zin = 29.5;
  const defs = { body: [L.BX, L.BV, L.BT, L.warpBody, Math.round(8 * q)], cabin: [L.CS, L.CV, L.CT, L.warpCabin, Math.round(12 * q)], wing: [L.WS, L.WV, L.WT, L.warpWing, Math.round(5 * q)] };
  for (const c of cells) {
    const [A, B, C, warp, sub] = defs[c.grid], idx = [c.i, c.j, c.k];
    for (let axis = 0; axis < 3; axis++) for (let s = 0; s < 2; s++) {
      const nb = idx.slice(); nb[axis] += s ? 1 : -1; const o = find.get(c.grid + nb.join(',')); if (o && o.part === c.part) continue;
      const f = { axis, s, out: !o && !(c.grid === 'cabin' && axis === 1 && s === 0) }, n = f.out ? (c.grid === 'body' && axis === 1 && s === 0 ? Math.round(5 * q) : sub) : Math.round(5 * q);
      const u = (axis + 1) % 3, v = (axis + 2) % 3, g = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
        const l = [0, 0, 0]; l[axis] = s; l[u] = i / n; l[v] = j / n;
        const p = warp(A[c.i] + (A[c.i + 1] - A[c.i]) * l[0], B[c.j] + (B[c.j + 1] - B[c.j]) * l[1], C[c.k] + (C[c.k + 1] - C[c.k]) * l[2]); g.push({ p, w: bindCell(c, p, l) });
      }
      let list = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = g[i * (n + 1) + j], b = g[(i + 1) * (n + 1) + j], d = g[(i + 1) * (n + 1) + j + 1], e = g[i * (n + 1) + j + 1]; if (s) list.push([a, b, d], [a, d, e]); else list.push([a, d, b], [a, e, d]); }
      if (c.grid === 'body') for (const x of wheelsX) { const [I, O] = cut(list, p => Math.hypot(p[0] - x, p[1] - WHEEL.yc) - WHEEL.arch), [, keep] = cut(I, p => zin - Math.abs(p[2])); list = O.concat(keep); }
      const key = c.part + (f.out ? 'o' : 'i' + axis + s);
      if (!f.out) { emit(list, key, c.n, 'raw', 2); continue; }
      let layers = [{ list, col: 'paint', fin: 0 }];
      for (const r of R) { if (!r.when(c, f)) continue; const next = [], hit = []; for (const y of layers) { let I = y.list; for (const fn of r.fns) { const [a, b] = cut(I, fn); I = a; if (b.length) next.push({ list: b, col: y.col, fin: y.fin }); } hit.push(...I); } if (hit.length) next.push({ list: hit, col: r.col, fin: r.fin }); layers = next; }
      for (const y of layers) emit(y.list, key, c.n, y.col, y.fin);
    }
  }
  /* Wheel arch liners. */
  const cellAt = (x, y, z) => { let best, bd = 1e9; for (const c of cells) if (c.grid === 'body') { const d = Math.hypot(c.o[0] - x, (c.o[1] - y) * 1.5, c.o[2] - z); if (d < bd) { bd = d; best = c; } } return best; };
  for (const x of wheelsX) for (const s of [-1, 1]) {
    const M = 28, a0 = -0.18, a1 = Math.PI + 0.18, arc = [];
    for (let i = 0; i <= M; i++) {
      const a = a0 + (a1 - a0) * i / M, px = x + Math.cos(a) * WHEEL.arch, py = WHEEL.yc + Math.sin(a) * WHEEL.arch;
      let lo = 0, hi = 1; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (L.warpBody(px, m, s)[1] < py) lo = m; else hi = m; }
      const zo = Math.abs(L.warpBody(px, lo, s)[2]) - 0.1; arc.push([[px, py, s * zin], [px, py, s * zo]]);
    }
    const mk = p => ({ p, c: cellAt(...p) }), put = (T, k) => { const c = CID.indexOf('liner'); const v = T.map(q => vert(point('L' + k + x + s, q.p, q.c.n, bindFree(q.c, q.p)), c)); tris[2].push(v); };
    const ctr = mk([x, 14, s * zin]);
    for (let i = 0; i < M; i++) { const [a, b] = arc[i].map(mk), [d, e] = arc[i + 1].map(mk); if (s > 0) { put([a, b, e], 'b'); put([a, e, d], 'b'); put([ctr, a, d], 'w'); } else { put([a, e, b], 'b'); put([a, d, e], 'b'); put([ctr, d, a], 'w'); } }
  }
  /* Wheels: a turned profile, bound to the hub and to the two node rings. */
  for (const w of car.wheels) {
    const Nr = WHEEL.NR, dA = Math.PI * 2 / Nr, S = q < 1 ? 36 : 64, h0 = WHEEL.z0 - 6, h1 = WHEEL.z1 + 4, r0 = WHEEL.z0, r1 = WHEEL.z1 - 1;
    const prof = [[0, 35], [13, 35], [13.2, 34], [17, 33.6], [18.6, 34.6], [19, 36.5], [19, 39.4], [18.2, 39.8], [18.2, 40.6], [19, 41], [19, 44], [18.2, 44.4], [18.2, 45.2], [19, 45.6], [19, 48.6], [18.6, 50.4], [17, 51.4], [14.2, 51.6], [13.7, 51], [12.7, 49.6], [11, 49.2], [6, 49.9], [3.4, 50.4], [3.2, 52], [2.4, 52.6], [0, 52.8]];
    const bindW = p => {
      const dx = p[0] - w.cx, dy = p[1] - WHEEL.yc, z = Math.abs(p[2]), rho = Math.hypot(dx, dy); let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI * 2;
      const i = Math.floor(a / dA) % Nr, u0 = a - i * dA, half = dA / 2, rc = WHEEL.ring * Math.cos(half) / Math.cos(u0 - half), u = 0.5 + Math.tan(u0 - half) / Math.tan(half) / 2, q = rho / rc, T = (z - h0) / (h1 - h0), g = (z - r0) / (r1 - r0), j = (i + 1) % Nr;
      return { n: [w.hub[0], w.hub[1], w.ring[0][i], w.ring[0][j], w.ring[1][i], w.ring[1][j], w.hub[0], w.hub[0]], w: [(1 - T) * (1 - q), T * (1 - q), q * (1 - g) * (1 - u), q * (1 - g) * u, q * g * (1 - u), q * g * u, 0, 0] };
    };
    const at = (k, i) => { const a = (i + 0.5) / S * Math.PI * 2; return { p: [w.cx + Math.cos(a) * prof[k][0], WHEEL.yc + Math.sin(a) * prof[k][0], w.sd * prof[k][1]], w: [0] }; };
    for (let k = 0; k < prof.length - 1; k++) {
      const face = k >= 19 && k <= 21, col = k < 1 ? 'inner' : k < 16 ? 'tyre' : k === 16 ? 'trim' : k < 19 ? 'rim' : k === 22 || k > 22 ? 'red' : 'rim', fin = k < 1 ? 2 : k < 17 ? 4 : k < 19 ? 3 : 0;
      let list = []; for (let i = 0; i < S; i++) { const a = at(k, i), b = at(k + 1, i), c = at(k + 1, i + 1), d = at(k, i + 1); if (w.sd > 0) list.push([a, d, b], [b, d, c]); else list.push([a, b, d], [b, c, d]); }
      const put = (li, col, fin) => { for (const T of li) { const v = T.map(q => { const b = bindW(q.p); return vert(point('w' + w.part + (k < 17 ? 't' : 'r' + (k > 21)), q.p, b.n, b.w), CID.indexOf(col)); }); if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) tris[fin].push(v); } };
      if (face) { const [sp, gap] = cut(list, p => { let m = 1e9; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; m = Math.min(m, seg(p[0] - w.cx, p[1] - WHEEL.yc, 0, 0, Math.cos(a) * 14, Math.sin(a) * 14)); } return m - 1.9; }); put(sp, 'rim', 3); put(gap, 'inner', 2); } else put(list, col, fin);
    }
  }
  /* Small fixed parts. */
  let gid = 0;
  function attach(geo, pt, col, fin) {
    const own = cells.filter(c => c.part === pt), pa = geo.attributes.position, id = 'g' + gid++, ids = [], c = CID.indexOf(col);
    const box = new THREE.Box3().setFromBufferAttribute(pa).getCenter(new THREE.Vector3()); let cell = own[0], bd = 1e9; for (const o of own) { const d = Math.hypot(o.o[0] - box.x, o.o[1] - box.y, o.o[2] - box.z); if (d < bd) { bd = d; cell = o; } }
    for (let i = 0; i < pa.count; i++) { const p = [pa.getX(i), pa.getY(i), pa.getZ(i)]; pts.push(p); N.push(cell.n); W.push(bindFree(cell, p)); ids.push(vert(pts.length - 1, c)); }
    const ix = geo.index ? geo.index.array : ids.map((_, i) => i); for (let i = 0; i < ix.length; i += 3) tris[fin].push([ids[ix[i]], ids[ix[i + 1]], ids[ix[i + 2]]]);
  }
  const Bx = (w, h, d, x, y, z, rz) => new THREE.BoxGeometry(w, h, d).rotateZ(rz || 0).translate(x, y, z), Sp = (r, sx, sy, sz, x, y, z) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z);
  const Cy = (r, l, ax, x, y, z) => { const g = new THREE.CylinderGeometry(r, r, l, 20); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
  for (const s of [-1, 1]) {
    const door = s < 0 ? P.doorL : P.doorR;
    attach(Sp(4.2, 0.8, 0.8, 1, 33, 55.5, s * 51), door, 'paint', 0); attach(Bx(2, 1.6, 8, 33, 52.8, s * 47.5), door, 'dark', 2);
    attach(Bx(8, 1.5, 1.6, -29, 43.5, s * 48.6), door, 'steel', 3);
    attach(Bx(7, 18, 2, -99, 61, s * 27, -0.2), P.wing, 'dark', 2); attach(Bx(26, 9, 1.8, -101, 70, s * 47.4, -0.12), P.wing, 'dark', 2);
    attach(Cy(2.6, 9, 'x', -119, 18.5, s * 24), P.bumperR, 'steel', 3); attach(Cy(1.9, 9.2, 'x', -119.2, 18.5, s * 24), P.bumperR, 'inner', 2);
  }
  for (const y of [25.8, 27.8, 29.8]) attach(Bx(1.6, 0.7, 37, 121.6 - (y - 25) * 0.05, y, 0), P.bumperF, 'steel', 3);
  attach(Bx(10, 1.6, 82, 113, 14.8, 0), P.bumperF, 'dark', 2);
  for (const x of wheelsX) attach(Cy(1.8, 66, 'z', x, WHEEL.yc, 0), P.chassis, 'steel', 3);

  /* Pack. */
  const np = pts.length, nv = verts.length, idx = new Uint32Array(tris.reduce((s, t) => s + t.length * 3, 0)), groups = []; let o = 0;
  tris.forEach((t, f) => { groups.push([o, t.length * 3, f]); for (const T of t) { idx[o++] = T[0]; idx[o++] = T[1]; idx[o++] = T[2]; } });
  const nodes = Uint16Array.from(N.flat()), weights = Float32Array.from(W.flat()), pid = Uint32Array.from(verts.map(v => v[0])), cid = Uint8Array.from(verts.map(v => v[1]));
  const lim = new Float32Array(idx.length); for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = pts[pid[idx[i + e]]], b = pts[pid[idx[i + (e + 1) % 3]]], d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1000; lim[i + e] = (1.6 * d + 0.0035) ** 2; }

  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(nv * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(nv * 3), 3), col = new THREE.BufferAttribute(new Float32Array(nv * 3), 3), index = new THREE.BufferAttribute(idx.slice(), 1);
  [pos, nor, col, index].forEach(a => a.setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('color', col); geo.setIndex(index); groups.forEach(g => geo.addGroup(...g));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  const Pp = new Float32Array(np * 3), Pn = new Float32Array(np * 3);
  const palette = CID.map(c => new THREE.Color(COLORS[c]));

  function update(x) {
    for (let i = 0, q = 0, o = 0; i < np; i++, q += 3, o += 8) { let a = 0, b = 0, c = 0; for (let k = 0; k < 8; k++) { const w = weights[o + k], n = 3 * nodes[o + k]; a += w * x[n]; b += w * x[n + 1]; c += w * x[n + 2]; } Pp[q] = a; Pp[q + 1] = b; Pp[q + 2] = c; }
    Pn.fill(0); const out = index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const A = 3 * pid[idx[i]], B = 3 * pid[idx[i + 1]], C = 3 * pid[idx[i + 2]];
      const ux = Pp[B] - Pp[A], uy = Pp[B + 1] - Pp[A + 1], uz = Pp[B + 2] - Pp[A + 2], vx = Pp[C] - Pp[A], vy = Pp[C + 1] - Pp[A + 1], vz = Pp[C + 2] - Pp[A + 2], wx = vx - ux, wy = vy - uy, wz = vz - uz;
      if (ux * ux + uy * uy + uz * uz > lim[i] || wx * wx + wy * wy + wz * wz > lim[i + 1] || vx * vx + vy * vy + vz * vz > lim[i + 2]) { out[i] = out[i + 1] = out[i + 2] = idx[i]; continue; } /* torn skin */
      out[i] = idx[i]; out[i + 1] = idx[i + 1]; out[i + 2] = idx[i + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      Pn[A] += nx; Pn[A + 1] += ny; Pn[A + 2] += nz; Pn[B] += nx; Pn[B + 1] += ny; Pn[B + 2] += nz; Pn[C] += nx; Pn[C + 1] += ny; Pn[C + 2] += nz;
    }
    for (let q = 0; q < Pn.length; q += 3) { const l = Math.sqrt(Pn[q] ** 2 + Pn[q + 1] ** 2 + Pn[q + 2] ** 2) || 1; Pn[q] /= l; Pn[q + 1] /= l; Pn[q + 2] /= l; }
    const pa = pos.array, na = nor.array; for (let i = 0, q = 0; i < nv; i++, q += 3) { const s = 3 * pid[i]; pa[q] = Pp[s]; pa[q + 1] = Pp[s + 1]; pa[q + 2] = Pp[s + 2]; na[q] = Pn[s]; na[q + 1] = Pn[s + 1]; na[q + 2] = Pn[s + 2]; }
    pos.needsUpdate = nor.needsUpdate = index.needsUpdate = true;
  }
  function paint() { const a = col.array; for (let i = 0; i < nv; i++) { const c = palette[cid[i]]; a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } col.needsUpdate = true; }
  const Pv = new Float32Array(np);
  function heat(val, ramp) {
    for (let i = 0, o = 0; i < np; i++, o += 8) { let s = 0, t = 0; for (let k = 0; k < 8; k++) { const w = weights[o + k]; if (w > 0) { s += w * val[nodes[o + k]]; t += w; } } Pv[i] = s / t; }
    const a = col.array, m = ramp.length - 1; for (let i = 0; i < nv; i++) { const c = ramp[Math.max(0, Math.min(m, Pv[pid[i]] * m | 0))]; a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } col.needsUpdate = true;
  }
  function setPaint(hex) { palette[0].set(hex); palette[CID.indexOf('raw')].set(hex).lerp(new THREE.Color('#8a8d96'), 0.45); palette[CID.indexOf('seam')].set(hex).multiplyScalar(0.18); }
  return { geo, update, paint, heat, setPaint, tris: idx.length / 3, points: np, raw: { nodes, weights, pid, cid, idx, pts, groups, names: CID, colors: COLORS } };
}
root.Lab.buildSkin = buildSkin;
})(window);
