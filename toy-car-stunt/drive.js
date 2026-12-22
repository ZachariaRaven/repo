/* Toy car stunt: game rules without graphics.
 * It uses the soft-body car of ../toy-car-lab/engine.js. It adds car control, track, obstacles and damage.
 * Units: metre, second, kilogram. Track frame: t = forward, n = up, r = right. */
(function (root) {
'use strict';
const { MATERIALS, P, Sim, WHEEL, buildCar } = root.Lab, G = 9.81;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mad = (p, ...q) => { const o = [p[0], p[1], p[2]]; for (let i = 0; i < q.length; i += 2) for (let c = 0; c < 3; c++) o[c] += q[i][c] * q[i + 1]; return o; };

/* The game cars are less stiff than the lab cars. This permits a longer time step, so a phone can keep up. */
const CARS = {
  abs: { name: 'Plastic', say: 'Tough. It dents first.', soft: 0.42, y: 0.85, joint: 0.95 },
  tpu: { name: 'Rubber', say: 'It bounces. It is the easiest car.', soft: 1, y: 0.8, joint: 1.0 },
  zinc: { name: 'Zinc', say: 'Heavy. It hits hard.', soft: 0.42, y: 0.8, joint: 0.65 },
  wood: { name: 'Wood', say: 'It splits. It is the hardest car.', soft: 0.32, y: 0.8, joint: 0.8 },
};
for (const k in CARS) { const m = MATERIALS[k], c = CARS[k]; MATERIALS['g' + k] = Object.assign({}, m, { K: m.K * c.soft, ey: m.ey / c.soft * c.y, joint: m.joint * c.joint, zeta: Math.max(m.zeta, 0.1) }); }

/* ---------- Track builder ---------- */
class Course {
  constructor(o) { Object.assign(this, o); this.p = [0, 0, 0]; this.h = 0; this.a = 0; this.slabs = []; this.things = []; this.path = []; this.s = 0; this.checks = []; this.w = 0.5; this.zone = {}; this.signs = []; o.make(this); this.length = this.s; this.end = this.path.length - 1; this.zone = {}; this.road(1.6); /* space to stop after the finish */ }
  axes() { const c = Math.cos(this.a), t = [c * Math.cos(this.h), Math.sin(this.a), c * Math.sin(this.h)], r = [-Math.sin(this.h), 0, Math.cos(this.h)]; return { t, n: cross(r, t), r }; }
  put(L, solid, o) { const A = this.axes(), n = Math.max(1, Math.round(L / 0.05)); for (let i = 0; i < n; i++) this.path.push({ p: mad(this.p, A.t, L * i / n), t: A.t, n: A.n, r: A.r, w: o.w, s: this.s + L * i / n, solid, zone: this.zone, rail: o.rail, col: o.col, thing: o.thing }); }
  seg(L, o = {}) {
    o = Object.assign({ w: this.w, rail: true }, o); const A = this.axes(), ext = o.ext || 0.002, th = 0.02;
    const b = { pos: mad(this.p, A.t, L / 2, A.n, -th), R: [A.t, A.n, A.r], half: [L / 2 + ext, th, o.w / 2], rail: o.rail, rad: Math.hypot(L / 2, o.w / 2) + 0.05, vel: [0, 0, 0] };
    if (this.open) { b.open = true; this.open = false; } this.slabs.push(b); o.slab = b; if (o.move) { b.base = b.pos.slice(); b.move = o.move; o.thing = b; this.things.push(b); } this.put(L, true, o); this.p = mad(this.p, A.t, L); this.s += L; return this;
  }
  road(L, o) { const n = Math.max(1, Math.ceil(L / 0.8)); for (let i = 0; i < n; i++) this.seg(L / n, o); return this; }
  /* Change the slope smoothly. */
  tilt(deg, L = 0.3, o) { const n = 6, d = deg * Math.PI / 180 - this.a; for (let i = 0; i < n; i++) { this.a += d / n; this.seg(L / n, o); } return this; }
  turn(deg, R = 0.8, o = {}) { const n = Math.max(3, Math.ceil(Math.abs(deg) / 7.5)), d = deg * Math.PI / 180 / n, L = 2 * R * Math.sin(Math.abs(d) / 2); for (let i = 0; i < n; i++) { this.h += d / 2; this.seg(L, Object.assign({ ext: this.w / 2 * Math.tan(Math.abs(d) / 2) + 0.002 }, o)); this.h += d / 2; } return this; }
  gap(L, dy = 0) { this.open = true; const a = this.a; this.a = Math.atan2(dy, L || 1e-6); const D = Math.hypot(L, dy); if (L > 0.01) this.put(D, false, { w: this.w }); this.p = mad(this.p, this.axes().t, D); this.s += D; this.a = L ? 0 : a; return this; }
  loop(R, shift) {
    const n = 40, w = this.w, h = this.h; this.w = 0.32; this.zone = { v: 5, guide: 1, stick: 9, cam: 'side', name: 'loop' }; const tilt = Math.atan2(shift, 2 * Math.PI * R), L = 2 * Math.PI * R / n;
    const o = this.p.slice(), r = this.axes().r, f = this.axes().t;
    for (let i = 0; i < n; i++) {
      const at = k => { const q = k / n * 2 * Math.PI; return mad(o, f, R * Math.sin(q), [0, 1, 0], R * (1 - Math.cos(q)), r, shift * k / n); }, p0 = at(i), p1 = at(i + 1), t = unit(mad(p1, p0, -1)), q = (i + 0.5) / n * 2 * Math.PI, up = unit(mad([0, 0, 0], f, -Math.sin(q), [0, 1, 0], Math.cos(q))), rr = unit(cross(t, up)), n2 = cross(rr, t), D = Math.hypot(...mad(p1, p0, -1));
      this.slabs.push({ pos: mad(p0, t, D / 2, n2, -0.02), R: [t, n2, rr], half: [D / 2 + 0.002, 0.02, this.w / 2], rail: true, rad: 0.25, vel: [0, 0, 0] });
      for (let k = 0; k < 2; k++) this.path.push({ p: mad(p0, t, D * k / 2), t, n: n2, r: rr, w: this.w, s: this.s + D * k / 2, solid: true, zone: this.zone, rail: true, col: 'loop' }); this.s += D;
    }
    this.p = at2(o, r, shift); this.w = w; this.h = h; this.a = 0; this.zone = {}; return this;
    function at2(o, r, s) { return mad(o, r, s); }
  }
  check() { this.checks.push(this.path.length - 1); this.path[this.path.length - 1].check = this.checks.length; return this; }
  sign(text) { this.signs.push({ i: Math.max(0, this.path.length - 1), text }); return this; }
  local(f, u, v) { const A = this.axes(); return mad(this.p, A.t, f, A.n, u, A.r, v); }
  add(o) { for (const [k, v] of Object.entries({ vel: [0, 0, 0], s: this.s, A: this.axes() })) if (!(k in o)) o[k] = v; this.things.push(o); return this; }
  /* ---- Obstacles. "f" is the distance ahead of the current position. ---- */
  bump(f, r = 0.12, up = 0.009) { return this.add({ kind: 'bump', shape: 'rod', pos: this.local(f, up - r, 0), u: this.axes().r, hz: this.w / 2, r, rad: this.w / 2 + 0.04, s: this.s + f }); }
  block(f, side, w = 0.24, h = 0.09) { const A = this.axes(); return this.add({ kind: 'block', shape: 'box', pos: this.local(f, h / 2, side), R: [A.t, A.n, A.r], half: [0.03, h / 2, w / 2], rad: 0.25, s: this.s + f }); }
  hammer(f, T = 2.6, ph = 0) {
    const len = 0.5, r = 0.055, top = this.local(f, 0.57, 0), A = this.axes(), amp = 1.05, th = { kind: 'hammer', shape: 'ball', pos: this.local(f, 0.07, 0), top, r, rad: 0.7, s: this.s + f, reach: 0.17 };
    const ang = t => amp * Math.sin((t / T + ph) * 2 * Math.PI); th.step = t => { const a = ang(t), v = amp * 2 * Math.PI / T * Math.cos((t / T + ph) * 2 * Math.PI) * len, s = Math.sin(a), c = Math.cos(a); for (let k = 0; k < 3; k++) { th.pos[k] = top[k] + A.r[k] * s * len - A.n[k] * c * len; th.vel[k] = v * (A.r[k] * c + A.n[k] * s); } };
    th.clear = t => Math.abs(Math.sin(ang(t))) * len > 0.15; return this.add(th);
  }
  press(f, T = 3, ph = 0) {
    const A = this.axes(), L = 0.13, th = { kind: 'press', shape: 'box', pos: this.local(f, 0.3, 0), base: this.local(f, 0, 0), R: [A.t, A.n, A.r], half: [L, 0.03, this.w / 2 - 0.02], rad: 0.4, s: this.s + f, reach: L + 0.13 };
    /* up 55%, down 6%, hold 12%, up again 27% */
    const y = t => { const q = ((t / T + ph) % 1 + 1) % 1, hi = 0.27, lo = 0.034; return q < 0.55 ? hi : q < 0.61 ? hi - (hi - lo) * (q - 0.55) / 0.06 : q < 0.73 ? lo : lo + (hi - lo) * (q - 0.73) / 0.27; };
    th.step = t => { const a = y(t), v = (y(t + 1e-3) - y(t - 1e-3)) / 2e-3; for (let k = 0; k < 3; k++) { th.pos[k] = th.base[k] + A.n[k] * (a + 0.03); th.vel[k] = A.n[k] * v; } th.warn = ((t / T + ph) % 1 + 1) % 1 > 0.36 && a > 0.26; }; th.clear = t => y(t) > 0.12; return this.add(th);
  }
  arm(f, T = 3, ph = 0, side = 1) {
    const A = this.axes(), piv = this.local(f, 0.035, side * (this.w / 2 + 0.03)), len = this.w - 0.03, th = { kind: 'arm', shape: 'rod', piv, pos: piv.slice(), u: [1, 0, 0], hz: len / 2, r: 0.014, om: 2 * Math.PI / T * side, rad: len, s: this.s + f, reach: 0.34 };
    const ang = t => (t / T + ph) * 2 * Math.PI * side; th.step = t => { const a = ang(t), c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 3; k++) { th.u[k] = A.t[k] * c - A.r[k] * s; th.pos[k] = piv[k] + th.u[k] * len / 2; } };
    th.clear = t => { const a = ang(t), v = side * (-Math.sin(a)); return v > -0.08; }; return this.add(th);
  }
  roller(f, T = 3, ph = 0) {
    const A = this.axes(), r = 0.055, c0 = this.local(f, r + 0.002, 0), amp = this.w / 2 + 0.12, th = { kind: 'roller', shape: 'ball', pos: c0.slice(), home: c0, r, rad: 0.5, s: this.s + f, amp, reach: 0.18 };
    const z = t => amp * Math.sin((t / T + ph) * 2 * Math.PI); th.step = t => { const a = z(t), v = amp * 2 * Math.PI / T * Math.cos((t / T + ph) * 2 * Math.PI); th.roll = a / r; for (let k = 0; k < 3; k++) { th.pos[k] = c0[k] + A.r[k] * a; th.vel[k] = A.r[k] * v; } }; th.clear = t => Math.abs(z(t)) > 0.19; return this.add(th);
  }
  shaker(L, amp = 0.004, hz = 5) { const n = Math.ceil(L / 0.4); for (let i = 0; i < n; i++) { const ph = i * 2.1, b = { move: (t, o) => { const w = 2 * Math.PI * hz; o.pos[1] = o.base[1] + amp * Math.sin(w * t + ph); o.vel[1] = amp * w * Math.cos(w * t + ph); } }; this.seg(L / n - 0.012, { move: b.move, col: 'shake' }); this.gapless(0.012); } return this; }
  gapless(L) { this.p = mad(this.p, this.axes().t, L); this.s += L; return this; }
  boost(L = 0.5) { this.zone = { boost: 5.4, v: 5.4, name: 'boost' }; this.road(L, { col: 'boost' }); this.zone = {}; return this; }
  slow(v) { this.zone = v ? { v } : {}; return this; }
}

const COURSES = [
  { id: 'first', name: 'Workbench', say: 'Bumps, blocks, a small jump and hammers.', make(c) {
    c.road(1.2).sign('Bumps').bump(0.4).bump(0.8).bump(1.2).road(1.8).check();
    c.turn(60).road(0.4).sign('Blocks').slow(1.7).block(0.6, -0.13).block(1.35, 0.13).block(2.1, -0.13).road(2.7).slow().check();
    c.turn(-90).road(0.7).sign('Jump: go fast').slow(3).road(0.9).tilt(13, 0.4).gap(0.4, -0.045).road(1.4).slow().check();
    c.turn(-60, 0.9).road(0.5).sign('Hammer').hammer(0.8, 2.2).road(1.7).check();
    c.turn(90).road(0.3).sign('Steps').slow(1.6); for (let i = 0; i < 3; i++) c.road(0.45).gapDown(0.026); c.road(0.5).slow().check();
    c.turn(-60).road(0.3).sign('Hammer and blocks').hammer(0.6, 2.2, 0.2).slow(1.8).block(1.4, 0.13).block(2.1, -0.13).road(2.7).slow().road(0.6); } },
  { id: 'press', name: 'Press shop', say: 'Presses, turning arms, a steel ball and a narrow bridge.', make(c) {
    c.road(1.3).sign('Press').press(0.7, 2.4).road(1.6).check();
    c.turn(-75).road(0.4).sign('Turning arm').arm(0.7, 3.6).road(1.6).check();
    c.turn(75).road(0.3).sign('Narrow bridge: go slowly').slow(1.7).road(1.6, { w: 0.23, rail: false, col: 'narrow' }).slow().road(0.6).check();
    c.sign('Steel ball').roller(0.7, 2.7).road(1.5).turn(90).road(0.5).check().sign('Two presses').press(0.6, 2.5).press(1.5, 2.5, 0.45).road(2.4).check();
    c.turn(-90).road(0.4).sign('Steps').slow(1.6); for (let i = 0; i < 4; i++) c.road(0.45).gapDown(0.028); c.road(0.6).slow().check();
    c.sign('Arm and hammer').arm(0.6, 3.4, 0.2, -1).hammer(1.6, 2.1, 0.4).road(2.3).check();
    c.turn(-70).road(0.3).sign('Narrow bridge and press').slow(1.7).road(1.2, { w: 0.23, rail: false, col: 'narrow' }).slow().road(0.5).press(0.4, 2.3, 0.3).road(1.4); } },
  { id: 'loop', name: 'Loop day', say: 'Two loops, a long jump, a shaking bridge and hammers.', make(c) {
    c.road(1.2).sign('Loop: hold the gas').boost(0.8).road(0.25).loop(0.42, 0.42).road(1.2).check();
    c.turn(80, 0.9).road(0.5).sign('Shaking bridge').slow(1.9).shaker(2).slow().road(0.6).check();
    c.turn(-80, 0.9).road(0.5).sign('Two hammers').hammer(0.7, 2.1).hammer(1.6, 2.1, 0.3).road(2.3).check();
    c.turn(80, 0.9).road(0.6).sign('Long jump: hold the gas').boost(0.7); c.zone = { v: 4.6, guide: 0.85 }; c.road(0.2).tilt(17, 0.5).gap(0.9, -0.05).slow(3).road(2.2).slow().check();
    c.turn(-80, 0.9).road(0.3).sign('Ball and blocks').slow(1.7).roller(0.6, 2.8).block(1.4, 0.13).block(2.1, -0.13).road(2.7).slow().check();
    c.turn(-60, 0.9).road(0.6).sign('Loop and press').boost(0.8).road(0.25).loop(0.42, 0.42).road(1.4).press(0.8, 2.4).road(1.7); } },
];
Course.prototype.gapDown = function (d) { this.p = mad(this.p, [0, 1, 0], -d); return this; };

/* ---------- Game ---------- */
const VMAX = 3.1;
class Game {
  constructor(courseId, carId, o = {}) {
    this.course = new Course(typeof courseId === 'string' ? COURSES.find(c => c.id === courseId) : courseId); this.car = o.car || buildCar(); this.sim = new Sim(this.car, { material: 'g' + carId }); this.carId = carId; if (o.wasm) this.fast = root.Lab.turbo(this.sim, o.wasm);
    const s = this.sim; this.floor = Math.min(...this.course.path.map(q => q.p[1])) - 0.55; s.extra = () => this.forces(); s.sample = () => {}; this._sample = Sim.prototype.sample;
    const pl = s.pairList; s.pairList = function () { if (this.debris) pl.call(this); else this.pairs = []; };
    this.input = { steer: 0, gas: 0, brake: 0 }; this.steer = 0; this.touch = new Float64Array(4).fill(-1); this.stamp = new Int32Array(this.car.n); this.near = []; this.time = 0; this.state = 'ready'; this.idx = 0; this.last = 0; this.falls = 0; this.damage = 0; this.events = []; this.lost = new Set(); this.flip = 0; this.stuck = 0; this.ctl = 0; this.acc = [0, 0, 0]; this.alp = [0, 0, 0]; this.com = [0, 0, 0]; this.top = 0;
    /* steering: the beams that hold the front hubs */
    this.rods = []; const cp = this.car.pos; this.car.beams.forEach((b, i) => { if (b.type !== 1) return; for (const w of this.car.wheels) if (w.cx > 0) for (const [h, q] of [[b.a, b.b], [b.b, b.a]]) if (w.hub.includes(h)) this.rods.push({ i, h: [cp[3 * h], cp[3 * h + 1], cp[3 * h + 2]], q: [cp[3 * q], cp[3 * q + 1], cp[3 * q + 2]], cx: w.cx / 1000, cz: w.sd * 0.043 }); });
    this.speed = 0; this.ground = 0; this.help = !!o.help; this.place(6); this.measure(); this.look();
  }
  place(i) {
    const q = this.course.path[i], s = this.sim; this.idx = i; s.pose([0, 1, 2].map(k => [q.t[k], q.n[k], q.r[k]]), [q.p[0], q.p[2]], q.p[1] + 0.001); this.steer = 0; this.turnWheels(); this.touch.fill(-1); this.body = 0; this.flip = this.stuck = 0; s.debris = false; this.own(); this.look();
  }
  own() { const s = this.sim, l = []; for (let i = 0; i < s.n; i++) if (s.active[i] && s.comp[i] === s.main) l.push(i); this.nodes = Uint16Array.from(l); }
  turnWheels() { const c = Math.cos(this.steer * 0.32), n = Math.sin(this.steer * 0.32), s = this.sim; for (const r of this.rods) { const x = r.h[0] - r.cx, z = r.h[2] - r.cz; s.L[r.i] = Math.hypot(r.cx + c * x - n * z - r.q[0], r.h[1] - r.q[1], r.cz + n * x + c * z - r.q[2]); } }
  /* Select the track pieces and obstacles that are near the car. */
  look() { const c = this.sim.center(), f = o => Math.hypot(o.pos[0] - c[0], o.pos[1] - c[1], o.pos[2] - c[2]) < o.rad + 0.3; const M = this.sim.debris ? 0.6 : 0.21, D = [0, 0, 0];
    this.near = this.course.slabs.filter(o => { for (let k = 0; k < 3; k++) D[k] = c[k] - o.pos[k]; return Math.abs(dot(D, o.R[0])) < o.half[0] + M && Math.abs(dot(D, o.R[2])) < o.half[2] + M && Math.abs(dot(D, o.R[1])) < M + 0.05; }); this.close = this.course.things.filter(o => o.shape && f(o)); }
  /* Rigid motion of the chassis: position, speed, axes and turn rate. */
  measure() {
    const s = this.sim, { x, v, m } = s, F = s.frame(), V = [0, 0, 0]; let M = 0; for (const i of s.chassis) { const q = 3 * i; M += m[i]; V[0] += m[i] * v[q]; V[1] += m[i] * v[q + 1]; V[2] += m[i] * v[q + 2]; } V[0] /= M; V[1] /= M; V[2] /= M;
    const w = [0, 0, 0], I = [1e-12, 1e-12, 1e-12], A = [F.X, F.Y, F.Z];
    for (const i of s.chassis) { const q = 3 * i, r = [x[q] - F.o[0], x[q + 1] - F.o[1], x[q + 2] - F.o[2]], u = [v[q] - V[0], v[q + 1] - V[1], v[q + 2] - V[2]], c = cross(r, u), r2 = dot(r, r); for (let k = 0; k < 3; k++) { const a = dot(r, A[k]); w[k] += m[i] * dot(c, A[k]); I[k] += m[i] * (r2 - a * a); } }
    this.F = F; this.V = V; this.w = w.map((q, k) => q / I[k]);
    /* The turn forces act about the mass centre of the full car. If not, they also push the car. */
    const o = [0, 0, 0]; let T = 0; for (const i of this.nodes) { const q = 3 * i; T += m[i]; o[0] += m[i] * x[q]; o[1] += m[i] * x[q + 1]; o[2] += m[i] * x[q + 2]; } this.com = o.map(q => q / T);
  }
  wheels() { const p = this.sim.parts; return [p[P.wheelFL], p[P.wheelFR], p[P.wheelRL], p[P.wheelRR]].map(q => q.attached); }
  control() {
    this.measure(); const { F, V, w } = this, s = this.sim, on = this.wheels(); let g = 0; for (let k = 0; k < 4; k++) if (on[k] && s.t - this.touch[k] < 0.02) g++; this.ground = g; const grip = g / 4, q = this.course.path[this.idx], z = q.zone;
    const vF = dot(V, F.X), vL = dot(V, F.Z); this.speed = vF; const run = this.state === 'run', gas = run ? this.input.gas : 0, br = run ? this.input.brake : this.state === 'ready' || this.state === 'over' ? 1 : 0.6; let st = run ? this.input.steer : 0;
    if (run && this.help && !z.guide && vF > -0.05) st = this.assist(st);
    if (z.guide) st += (this.aim(0.3) - st) * z.guide; this.steer += clamp(st - this.steer, -0.012, 0.012) * 1.6; this.turnWheels();
    let a = 0; if (z.boost && gas > 0) a = clamp((z.boost - vF) * 14, 0, 30); else if (gas > br) a = gas * 9.5 * clamp((z.guide ? 5.2 : VMAX) - vF, -0.25, 1); else a = -clamp(vF * 0.9, -1.5, 1.5);
    if (br > gas) a = vF > 0.12 || !run ? -clamp(vF * 22, -13, 13) * br : 6 * -clamp(vF + 1.1, 0, 1) * br; a *= grip;
    const lat = clamp(-vL * 26, -15, 15) * grip, stick = z.stick && g ? -z.stick : 0;
    for (let k = 0; k < 3; k++) this.acc[k] = F.X[k] * a + F.Z[k] * lat + F.Y[k] * stick;
    /* shock absorbers: they stop most of the bounce after a landing */
    const up = dot(V, q.n), soon = Math.max(...this.touch) > s.t - 0.03; const ahead = this.course.path[Math.min(this.course.end, this.idx + 3)]; if (soon && up > 0.1 && q.solid && ahead.solid && z.name !== 'loop') { const d = clamp((up - 0.1) * 110, 0, 130); for (let k = 0; k < 3; k++) this.acc[k] -= q.n[k] * d; }
    const kap = this.steer * Math.min(4.2, 13 / Math.max(vF * vF, 0.01)), bias = (on[0] ? 0 : -0.5) + (on[1] ? 0 : 0.5); let yaw = clamp((-vF * kap - bias * vF - w[1]) * 45, -260, 260) * grip, roll = 0, pitch = 0;
    if (g === 0 && F.Y[1] > -0.2 && s.t - (this.body || 0) > 0.03) { /* in the air: the driver aid keeps the car level */
      const up = [0, 1, 0], e = cross(F.Y, up); roll = clamp(dot(e, F.X) * 160 - w[0] * 14, -120, 120); const want = clamp(V[1] * 0.1, -0.2, 0.2), e2 = dot(e, F.Z) + want; pitch = clamp(e2 * 160 - w[2] * 14, -120, 120); yaw = -w[1] * 6;
      if (this.help && run && F.X[0] * q.t[0] + F.X[2] * q.t[2] > 0.5) { /* and in line with the road */
        const off = dot(mad(this.com, q.p, -1), q.r), k = clamp(-dot(V, q.r) * 7 - off * 22 + st * 1.2, -7, 7); for (let j = 0; j < 3; j++) this.acc[j] += q.r[j] * k; yaw = clamp(dot(cross(F.X, q.t), F.Y) * 120 - w[1] * 14, -120, 120); } }
    for (let k = 0; k < 3; k++) this.alp[k] = F.X[k] * roll + F.Y[k] * yaw + F.Z[k] * pitch;
  }
  /* Steering help: the input sets an angle to the road. With no input, the car goes parallel to the road. */
  assist(st) {
    const P0 = this.course.path, q = P0[this.idx], n = P0[Math.min(this.course.end, this.idx + 3)], F = this.F, off = dot(mad(this.com, q.p, -1), q.r); if (dot(F.X, n.t) < 0.2) return st;
    const m = P0[Math.min(this.course.end, this.idx + 10)], thin = q.col === 'narrow' || m.col === 'narrow', a = thin ? st * 0.16 - clamp(off * 5, -0.45, 0.45) : st * Math.min(0.55, 0.95 / Math.max(this.speed, 0.5)), /* less angle at a high speed */ d = mad(mad([0, 0, 0], n.t, Math.cos(a)), n.r, Math.sin(a)); return clamp(Math.atan2(dot(d, F.Z), dot(d, F.X)) * 2.8, -1, 1);
  }
  /* Steer to a point on the centre line. The autopilot and the loop guide use this. */
  aim(d) { const p = this.course.path, q = p[Math.min(this.course.end, this.idx + Math.round(d / 0.05))], F = this.F, e = mad(q.p, F.o, -1); return clamp(Math.atan2(dot(e, F.Z), Math.max(0.05, dot(e, F.X))) * 3.2, -1, 1); }
  forces() {
    const s = this.sim, { x, f, m } = s; if (this.ctl-- <= 0) { this.ctl = 7; this.control(); }
    const a = this.acc, b = this.alp, o = this.com, N = this.nodes;
    for (let k = 0; k < N.length; k++) { const i = N[k], q = 3 * i, M = m[i], rx = x[q] - o[0], ry = x[q + 1] - o[1], rz = x[q + 2] - o[2]; f[q] += M * (a[0] + b[1] * rz - b[2] * ry); f[q + 1] += M * (a[1] + b[2] * rx - b[0] * rz); f[q + 2] += M * (a[2] + b[0] * ry - b[1] * rx); }
    for (const c of this.near) this.slab(c); for (const c of this.close) this.hit(c); this.ground0();
  }
  ground0() { const s = this.sim, x = s.x, y = this.floor; for (let i = 0; i < s.n; i++) if (s.active[i] && x[3 * i + 1] < y + 0.001) this.push(i, y + 0.001 - x[3 * i + 1], 0, 1, 0, 0, 0, 0, 0.6); }
  push(i, pen, nx, ny, nz, Vx, Vy, Vz, mu) {
    const { v, f, m, h, kc } = this.sim, q = 3 * i, ux = v[q] - Vx, uy = v[q + 1] - Vy, uz = v[q + 2] - Vz, vn = ux * nx + uy * ny + uz * nz; if (vn > 0.45) return 0; /* a surface must not throw a node: this limits false energy */
    const N = kc[i] * Math.min(pen, 0.006) - 0.25 * Math.sqrt(kc[i] * m[i]) * vn; if (N <= 0) return 0;
    const tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz, vt = Math.sqrt(tx * tx + ty * ty + tz * tz), T = vt > 1e-9 ? Math.min(mu * N, 0.3 * m[i] * vt / h) / vt : 0; f[q] += N * nx - T * tx; f[q + 1] += N * ny - T * ty; f[q + 2] += N * nz - T * tz; return N;
  }
  /* A track piece: the top face carries the car, and the rails push it back. */
  slab(c) {
    const s = this.sim, { x, n, active } = s, part = this.car.part, rad = this.car.rad, [t, u, r] = c.R, p = c.pos, H = c.half, st = this.stamp, id = s.steps, V = c.vel;
    for (let i = 0, q = 0; i < n; i++, q += 3) {
      if (!active[i]) continue; const dx = x[q] - p[0], dy = x[q + 1] - p[1], dz = x[q + 2] - p[2], b = dx * u[0] + dy * u[1] + dz * u[2] - H[1]; if (b > 0.034 || b < -2 * H[1]) continue;
      const a = dx * t[0] + dy * t[1] + dz * t[2]; if (a > H[0] || a < -H[0]) continue; const e = dx * r[0] + dy * r[1] + dz * r[2], E = e < 0 ? -e : e, R = rad[i]; if (E > H[2] + 0.014) continue; const w = part[i] >= P.wheelFL;
      if (c.rail && b < 0.034) { const k = E + R - H[2]; if (k > 0) { const g = e > 0 ? -1 : 1; this.push(i, k, g * r[0], g * r[1], g * r[2], V[0], V[1], V[2], 0.12); this.body = s.t; } }
      if (c.open && b < -0.005 && a + H[0] < 0.012) { this.push(i, a + H[0] + R, -t[0], -t[1], -t[2], 0, 0, 0, 0.2); st[i] = id; continue; } /* the open end of a landing is a wall */
      const pen = R - b; if (pen > 0 && pen < 0.016 && st[i] !== id) { st[i] = id; const N = this.push(i, pen, u[0], u[1], u[2], V[0], V[1], V[2], w ? 0.7 : 0.28); if (w) this.touch[part[i] - P.wheelFL] = s.t; else if (N > 0) this.body = s.t; if (N > 6 && !w) this.scrape = Math.max(this.scrape || 0, N); }
    }
  }
  hit(c) {
    const s = this.sim, { x, v, f, n, active, kc, m } = s, rad = this.car.rad, part = this.car.part, p = c.pos, V = c.vel; let sum = 0;
    if (c.shape === 'box') {
      const [t, u, r] = c.R, H = c.half;
      for (let i = 0, q = 0; i < n; i++, q += 3) {
        if (!active[i]) continue; const dx = x[q] - p[0], dy = x[q + 1] - p[1], dz = x[q + 2] - p[2], R = rad[i], b = dx * u[0] + dy * u[1] + dz * u[2], pb = H[1] + R - Math.abs(b); if (pb <= 0) continue; const a = dx * t[0] + dy * t[1] + dz * t[2], pa = H[0] + R - Math.abs(a); if (pa <= 0) continue; const e = dx * r[0] + dy * r[1] + dz * r[2], pe = H[2] + R - Math.abs(e); if (pe <= 0) continue;
        const A = pa <= pb && pa <= pe ? t : pb <= pe ? u : r, g = (A === t ? a : A === u ? b : e) > 0 ? 1 : -1; sum += this.push(i, A === t ? pa : A === u ? pb : pe, g * A[0], g * A[1], g * A[2], V[0], V[1], V[2], 0.3);
      }
    } else {
      const rod = c.shape === 'rod', U = c.u, om = c.om || 0, pv = c.piv || p, S = this.car.skin, L = n + S.length / 4;
      for (let j = 0; j < L; j++) {
        const face = j >= n, o = 4 * (j - n); let X, Y, Z, R = 0; if (face) { if (!active[S[o]]) continue; X = Y = Z = 0; for (let k = 0; k < 4; k++) { const q = 3 * S[o + k]; X += x[q] / 4; Y += x[q + 1] / 4; Z += x[q + 2] / 4; } } else { if (!active[j]) continue; X = x[3 * j]; Y = x[3 * j + 1]; Z = x[3 * j + 2]; R = rad[j]; }
        let dx = X - p[0], dy = Y - p[1], dz = Z - p[2]; if (rod) { const a = dx * U[0] + dy * U[1] + dz * U[2]; if (a > c.hz || a < -c.hz) continue; dx -= a * U[0]; dy -= a * U[1]; dz -= a * U[2]; }
        const d2 = dx * dx + dy * dy + dz * dz, Q = c.r + R; if (d2 >= Q * Q) continue; const d = Math.sqrt(d2) || 1e-9, nx = dx / d, ny = dy / d, nz = dz / d, Vx = V[0] + om * (Z - pv[2]), Vz = V[2] - om * (X - pv[0]);
        if (!face) { const N = this.push(j, Q - d, nx, ny, nz, Vx, V[1], Vz, 0.3); sum += N; if (N && c.kind === 'bump' && part[j] >= P.wheelFL) this.touch[part[j] - P.wheelFL] = s.t; }
        else { const A = S[o]; let vn = -(Vx * nx + V[1] * ny + Vz * nz); for (let k = 0; k < 4; k++) { const q = 3 * S[o + k]; vn += (v[q] * nx + v[q + 1] * ny + v[q + 2] * nz) / 4; } const K = Math.min(kc[S[o]], kc[S[o + 1]], kc[S[o + 2]], kc[S[o + 3]]), N = 2 * K * Math.min(Q - d, 0.006) - 0.5 * Math.sqrt(K * m[A]) * vn; if (N <= 0 || vn > 0.45) continue; sum += N; for (let k = 0; k < 4; k++) { const q = 3 * S[o + k]; f[q] += N * nx / 4; f[q + 1] += N * ny / 4; f[q + 2] += N * nz / 4; } }
      }
    }
    if (sum > 0 && c.kind !== 'bump') this.body = s.t; if (sum > (this.bang || 0) && c.kind !== 'bump') this.bang = sum;
  }
  clock() { return this.sim.t; }
  /* Move the game by dt seconds. limit() tells the game to stop when the frame time is used. */
  advance(dt, limit) {
    const s = this.sim, n = Math.max(1, Math.round(dt / s.h)); let i = 0; this.look(); for (const o of this.course.things) if (o.shape && o.step && !this.close.includes(o)) o.step(s.t);
    this.bang = 0; this.scrape = 0; this.shock = 0;
    for (; i < n; i++) {
      if ((i & 3) === 0) { const t = s.t; for (const o of this.close) if (o.step) o.step(t); for (const o of this.near) if (o.move) o.move(t, o); }
      s.step(); if (s.shock > this.shock) this.shock = s.shock; if ((i & 63) === 63 && limit && limit()) { i++; break; }
    }
    if (this.state === 'run') this.time += i * s.h; if (s.dirty) s.sever(); this._sample.call(s); this.rules(i * s.h); return i * s.h;
  }
  rules(dt) {
    const s = this.sim, P0 = this.course.path, c = this.com; let best = 1e9, k = this.idx; for (let i = Math.max(0, this.idx - 10); i <= Math.min(this.course.end, this.idx + 24); i++) { const q = P0[i].p, d = Math.hypot(q[0] - c[0], (q[1] + 0.03 - c[1]), q[2] - c[2]); if (d < best) { best = d; k = i; } } this.idx = k; this.off = best;
    /* parts */
    let deb = false; for (let i = 0; i < s.n; i++) if (s.active[i] && s.comp[i] !== s.main) { const q = 3 * i; if (Math.hypot(s.x[q] - c[0], s.x[q + 1] - c[1], s.x[q + 2] - c[2]) > 0.9 || s.age[i] > 2.5) s.active[i] = 0; else deb = true; } s.debris = deb; if (s.broken !== this._b || s.torn !== this._t) { this._b = s.broken; this._t = s.torn; this.own(); }
    s.parts.forEach((p, i) => { if (!p.attached && !this.lost.has(i)) { this.lost.add(i); this.events.push({ type: 'lost', part: i, name: p.name }); } });
    let d = 0, n = 0; for (let i = 0; i < s.n; i++) if (this.car.part[i] < P.wheelFL) { d += s.damage[i]; n++; } let wl = 0, pl = 0; this.lost.forEach(i => i >= P.wheelFL ? wl++ : pl++); this.damage = Math.max(this.damage, Math.min(100, 100 * (1 - Math.exp(-2.4 * d / n)) + 4 * pl + 15 * wl + 4 * this.falls));
    if (this.state !== 'run') return;
    for (let i = 0; i < this.course.checks.length; i++) { const q = this.course.checks[i]; if (this.idx >= q && q > this.last && P0[q].solid) { this.last = q; this.events.push({ type: 'check', n: i + 1 }); } }
    if (this.idx >= this.course.end - 4) { this.state = 'done'; this.events.push({ type: 'finish' }); return; } if (this.damage >= 100 || wl > 1) { this.state = 'over'; this.events.push({ type: 'over', why: wl > 1 ? 'The car has only two wheels.' : 'The damage is 100%.' }); return; }
    const q = P0[this.idx], low = c[1] < q.p[1] - 0.22 && q.zone.name !== 'loop', up = this.F.Y, bad = q.zone.name === 'loop' ? dot(up, q.n) < 0 : up[1] < 0.25; this.wrong = dot(this.F.X, q.t) < -0.3 && this.ground > 1 ? (this.wrong || 0) + dt : 0; this.flip = bad && this.ground < 3 ? this.flip + dt : 0; this.side = best > q.w / 2 + 0.12 && this.ground === 0 ? (this.side || 0) + dt : 0;
    if (low || this.flip > 0.9 || (this.side > 0.8 && q.zone.name !== 'loop') || c[1] < this.floor + 0.12) { this.back(true); }
  }
  back(fell) { if (this.state !== 'run') return; const at = this.course.path[this.idx].s; if (fell) this.falls++; this.place(Math.max(6, this.last)); this.events.push({ type: 'back', fell, at }); }
  start() { this.state = 'run'; }
  stars() { return this.state !== 'done' ? 0 : this.damage < 20 ? 3 : this.damage < 50 ? 2 : 1; }
  /* Simple driver for tests: it follows the line and waits for the obstacles. */
  pilot(careful = true) {
    const q = this.course.path[Math.min(this.course.end, this.idx + 5)], v = this.speed; let want = q.zone.v || 2.3; const t = this.sim.t; let steer = this.aim(0.2 + 0.1 * v);
    for (const o of this.course.things) { if (o.kind === 'block') { const d = o.s - q.s + 0.25; if (d > -0.1 && d < 0.55) { const F = this.F, side = dot(mad(o.pos, this.course.path[this.idx].p, -1), this.course.path[this.idx].r) > 0 ? -0.135 : 0.135, i = Math.min(this.course.end, this.idx + 6), g = this.course.path[i], e = mad(mad(g.p, g.r, side), F.o, -1); steer = clamp(Math.atan2(dot(e, F.Z), Math.max(0.05, dot(e, F.X))) * 3, -1, 1); want = 1.3; } }
      if (careful && o.clear && o !== this.go) { const d = o.s - this.course.path[this.idx].s, R = o.reach + 0.13; if (d > R - 0.12 && d < R + 0.45) { let ok = true; const D = Math.max(0, d - R), T = x => v > 1.4 ? x / v : (Math.sqrt(v * v + 2 * 7 * Math.min(x, 0.25)) - v) / 7 + Math.max(0, x - 0.25) / 1.9; for (let k = 0; k <= 16; k++) if (!o.clear(t + T(D) + k / 16 * (T(D + 2 * R) - T(D)) * 1.1)) ok = false; if (!ok) want = d < R + 0.22 ? 0 : 0.7; else if (d < R + 0.24) this.go = o; } } }
    if (this.wrong > 1) this.back(false);
    this.input.steer = steer; this.input.gas = v < want ? 1 : 0; this.input.brake = v > want + 0.3 || want === 0 ? 1 : 0; if (want === 0 && v < 0.05) this.input.brake = 0;
  }
}
root.Stunt = { Game, Course, COURSES, CARS, VMAX, mad, dot, cross };
})(typeof window === 'undefined' ? globalThis : window);
