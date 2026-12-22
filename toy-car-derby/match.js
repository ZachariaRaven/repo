/* Toy car derby: the rules, the hazards and the bot drivers. No graphics here, so tests can run full matches. */
(function (root) {
'use strict';
const { World } = root.Derby, NC = World.NC, H = World.H, cl = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
const DRIVERS = [
  { name: 'You', color: '#1746d1', num: 7 },
  { name: 'Rusty', color: '#d8451a', num: 3, aggr: 1, back: 0.5, say: 'Goes for the nearest car' },
  { name: 'Bolt', color: '#f2c414', num: 1, aggr: 0.8, back: 0.2, far: true, say: 'Likes long, fast hits' },
  { name: 'Mama Crush', color: '#c22a86', num: 9, aggr: 0.9, back: 1, say: 'Hits with the rear bumper' },
  { name: 'Dozer', color: '#2f9e44', num: 5, aggr: 1, back: 0.4, strong: true, say: 'Goes for the strongest car' },
];
const LEVELS = { easy: { name: 'Easy', skill: 0.45, dmg: 0.6, gang: 0 }, normal: { name: 'Normal', skill: 0.7, dmg: 0.77, gang: 0.1 }, hard: { name: 'Hard', skill: 1, dmg: 1, gang: 0.3 } };
const ARENA = { ax: 34, az: 26, r: 16, pit: 3.3, ball: { x: -16, z: 0, top: 12.2, len: 10.4, r: 1.4, amp: 0.95 }, press: { x: 16, z: 0, h: 2.7 }, arm: { x: 0, z: -14.5, len: 5.2 },
  vents: [[-8, 9], [8, 9], [-8.5, -8], [8.5, -8]], ramps: [{ x: -4, z: 16.5, a: 0 }, { x: 18, z: -14.5, a: Math.PI }], pads: [{ x: -14, z: 16.5, a: 0 }, { x: 27, z: -13, a: Math.PI }],
  barrels: [[7.5, 15.5], [9, 18], [-26, 9], [26, 8], [-26, -9], [-13, -17]] };
const SH = { ball: 0, press: 1, armA: 2, armB: 3, ramp: 4, post: 6, pillar: 7, rock: 11, weight: 12, barrel: 13 };
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

class Match {
  constructor(world, o = {}) {
    this.w = world; this.level = LEVELS[o.level || 'normal']; this.rnd = rng(o.seed || (Math.random() * 1e9 | 0)); this.t = 0; this.acc = 0; this.events = []; this.auto = !!o.auto; this.state = 'ready'; this.final = 0; this.ring = 0; world.material(o.material || 'zinc'); this.order = [];
    const A = ARENA; world.Par[0] = 0; world.Par[1] = A.pit; world.Par[5] = A.ax; world.Par[6] = A.az; world.Par[7] = A.r;
    const a0 = this.rnd() * TAU, slots = [0, 1, 2, 3, 4]; for (let i = 4; i > 0; i--) { const j = this.rnd() * (i + 1) | 0; [slots[i], slots[j]] = [slots[j], slots[i]]; }
    this.cars = DRIVERS.map((d, i) => { const p = START[slots[i]]; world.place(i, p[0], p[1], Math.atan2(-p[1], -p[0])); return { i, ...d, hp: 100, burn: 0, off: [], wheels: 4, alive: true, nitro: 0.6, still: 0, by: -1, byT: 0, dealt: 0, kos: 0, hits: 0, input: { gas: 0, steer: 0, brake: 0, boost: 0 }, ai: { mode: 'hunt', t: 0, tgt: -1, think: this.rnd() * 0.4, side: 1 }, fire: 0, lastHp: 100, boosting: false, wake: 0 }; }); void a0;
    this.setup();
  }
  shape(i, o) { const s = this.w.S, q = i * 16; if (o === null) { s.fill(0, q, q + 16); return; } const d = { t: 0, p: [0, 0, 0], v: [0, 0, 0], r: 0, h: [0, 0, 0], a: 0, w: 0, m: 1, ...o }; s.set([d.t, ...d.p, ...d.v, d.r, ...d.h, Math.cos(d.a), Math.sin(d.a), d.w, d.m, 0], q); }
  setup() {
    const A = ARENA, y = (x, z) => this.w.height(x, z); this.w.S.fill(0);
    this.ball = { a: A.ball.amp, x: 0, y: 0, z: 0 }; this.press = { y: 4.6, st: 'up', t: 3.5, warn: false }; this.pit = { open: 0, want: false, t: 14, warn: false }; this.vents = A.vents.map(([x, z], i) => ({ x, z, t: 4 + i * 2.1, on: false, warn: false })); this.weight = { st: 'off', t: 16, x: 0, z: 0, y: 40 }; this.arm = { a: 0, w: 1.15 };
    A.ramps.forEach((r, i) => { this.shape(SH.ramp + i, { t: 4, p: [r.x, y(r.x, r.z) + 0.75, r.z], h: [3.4, 0.85, 2.1], a: r.a }); });
    this.shape(SH.post, { t: 3, p: [A.arm.x, 0.7, A.arm.z], h: [0.45, 1, 0.45] });
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((s, i) => this.shape(SH.pillar + i, { t: 3, p: [A.press.x + s[0] * 3.7, 2.5, A.press.z + s[1] * 3.7], h: [0.32, 3, 0.32] }));
    this.shape(SH.rock, { t: 5, p: [-4, y(-4, 8.5) + 1.3, 8.5], r: 1.3, m: 2200 }); this.rockT = 6;
    this.barrels = A.barrels.map(([x, z], i) => { const b = { x, z, y: y(x, z), on: true, t: 0, i }; this.shape(SH.barrel + i, { t: 6, p: [x, b.y + 0.55, z], r: 0.42, h: [0, 0.6, 0] }); return b; });
  }
  say(type, o) { this.events.push(Object.assign({ type }, o)); }
  start() { this.state = 'run'; }
  pos(i) { const c = this.w.C, q = i * 32; return { x: c[q], y: c[q + 1], z: c[q + 2], vx: c[q + 3], vy: c[q + 4], vz: c[q + 5], fx: c[q + 6], fz: c[q + 8], up: c[q + 10], rx: c[q + 12], rz: c[q + 14], v: c[q + 22], g: c[q + 18], turn: c[q + 23], side: c[q + 24] }; }
  boom(x, y, z, R, v, by, why) { this.w.w.blast(x, y, z, R, v); this.say('boom', { x, y, z, R }); for (const c of this.cars) { if (!c.alive) continue; const p = this.pos(c.i), d = Math.hypot(p.x - x, p.z - z); if (d < R) this.hurt(c, 15 * (1 - d / R) + 3, by, why || 'An explosion'); } }
  hurt(c, d, by, why) { if (!c.alive) return; if (c.i === 0 && !this.auto) d *= this.level.dmg; c.burn += d; if (why) c.why = why; if (by >= 0 && by !== c.i) { c.by = by; c.byT = 5; } }
  hazards(dt) {
    const A = ARENA, S = this.w.S, t = this.t, k = 1 / dt, late = this.final > 0;
    { const b = A.ball, om = Math.sqrt(10.5 / b.len) * 1.02, a = b.amp * Math.cos(om * t), y = b.top - Math.cos(a) * b.len, z = b.z + Math.sin(a) * b.len, o = this.ball, f = this.t > 0 && o.y; this.shape(SH.ball, { t: 1, p: f ? [b.x, o.y, o.z] : [b.x, y, z], v: f ? [0, (y - o.y) * k, (z - o.z) * k] : [0, 0, 0], r: b.r }); o.a = a; o.x = b.x; o.y = y; o.z = z; }
    { const p = this.press, y0 = p.y; p.t -= dt; if (p.st === 'up') { p.warn = p.t < 1.3; if (p.t <= 0) { p.st = 'down'; this.say('press', {}); } } else if (p.st === 'down') { p.y = Math.max(0.95, p.y - dt * 15); if (p.y <= 0.95) { p.st = 'hold'; p.t = 1; this.say('slam', { x: A.press.x, z: A.press.z }); } } else if (p.st === 'hold') { if (p.t <= 0) p.st = 'rise'; } else { p.warn = false; p.y = Math.min(4.6, p.y + dt * 2.2); if (p.y >= 4.6) { p.st = 'up'; p.t = late ? 2.4 : 3.6; } }
      this.shape(SH.press, { t: 3, p: [A.press.x, y0, A.press.z], v: [0, (p.y - y0) * k, 0], h: [A.press.h, 0.45, A.press.h] }); }
    { const m = this.arm, r = A.arm; m.w = (late ? 1.7 : 1.15) * (Math.sin(t * 0.13) > -0.6 ? 1 : -1); for (const j of [0, 1]) this.shape(SH.armA + j, { t: 2, p: [r.x, 0.85, r.z], h: [r.len, 0, 0], r: 0.33, a: m.a + j * Math.PI, w: m.w }); m.a += m.w * dt; }
    { const p = this.pit; p.t -= dt; if (!p.want) { p.warn = p.t < 2; if (p.t <= 0) { p.want = true; p.t = late ? 1e9 : 7; p.warn = false; this.say('pit', { open: true }); } } else if (p.t <= 0) { p.want = false; p.t = 15; this.say('pit', { open: false }); } p.open = cl(p.open + (p.want ? dt : -dt) * 2.5, 0, 1); this.w.Par[0] = p.open > 0.5 ? 1 : 0; }
    for (const v of this.vents) { v.t -= dt; if (!v.on) { v.warn = v.t < 1; if (v.t <= 0) { v.on = true; v.t = 2.2; v.warn = false; this.say('flame', v); } } else { if (v.t <= 0) { v.on = false; v.t = (late ? 3 : 6) + this.rnd() * 2; } for (const c of this.cars) { const p = this.pos(c.i); if (Math.hypot(p.x - v.x, p.z - v.z) < 2.7 && p.y < 5) { this.hurt(c, 9 * dt, -1, 'The flames'); c.fire = Math.max(c.fire, 1.2); } } } }
    for (const b of this.barrels) { const q = (SH.barrel + b.i) * 16; if (b.on) { if (S[q + 15] > 0) { const by = S[q + 15] - 1; b.on = false; b.t = 18; this.shape(SH.barrel + b.i, null); this.boom(b.x, b.y + 0.4, b.z, 6.5, 10.5, -1, 'A fuel barrel'); void by; } } else { b.t -= dt; if (b.t <= 0 && !this.cars.some(c => Math.hypot(this.pos(c.i).x - b.x, this.pos(c.i).z - b.z) < 5)) { b.on = true; this.shape(SH.barrel + b.i, { t: 6, p: [b.x, b.y + 0.55, b.z], r: 0.42, h: [0, 0.6, 0] }); } } }
    { const q = SH.rock * 16; this.rockT -= dt; if (S[q + 2] < -9) { this.shape(SH.rock, { t: 5, p: [A.ax - 6, 9, 4], r: 1.3, m: 2200 }); this.rockT = 3; } if (this.rockT <= 0) { const l = this.cars.filter(c => c.alive); if (l.length) { const p = this.pos(l[this.rnd() * l.length | 0].i), dx = p.x - S[q + 1], dz = p.z - S[q + 3], d = Math.hypot(dx, dz) || 1; S[q + 4] = dx / d * 12; S[q + 6] = dz / d * 12; S[q + 5] = 1.5; this.say('rock', {}); } this.rockT = late ? 5 : 8; } const f = Math.exp(-dt * 0.12); S[q + 4] *= f; S[q + 6] *= f; }
    { const m = this.weight; m.t -= dt; const h = 1.1; if (m.st === 'off') { if (m.t <= 0) { const l = this.cars.filter(c => c.alive); if (l.length) { const p = this.pos(l[this.rnd() * l.length | 0].i); let x = p.x + p.vx * 0.9 + (this.rnd() - 0.5) * 3, z = p.z + p.vz * 0.9 + (this.rnd() - 0.5) * 3; if (Math.hypot(x, z) < 6 || Math.hypot(x - A.press.x, z) < 6 || Math.hypot(x - A.arm.x, z - A.arm.z) < 7.5 || Math.abs(x) > 27 || Math.abs(z) > 19) m.t = 1; else { m.x = x; m.z = z; m.st = 'warn'; m.t = 1.7; m.y = 34; this.say('weight', { x, z }); } } } }
      else if (m.st === 'warn') { if (m.t <= 0) { m.st = 'fall'; m.v = 12; } } else if (m.st === 'fall') { const y0 = m.y, g = this.w.height(m.x, m.z) + h; m.v += 30 * dt; m.y = Math.max(g, m.y - m.v * dt); this.shape(SH.weight, { t: 3, p: [m.x, y0, m.z], v: [0, (m.y - y0) * k, 0], h: [1.5, h, 1.5] }); if (m.y <= g) { m.st = 'sit'; m.t = 4; this.say('slam', { x: m.x, z: m.z, big: true }); } }
      else if (m.st === 'sit') { this.shape(SH.weight, { t: 3, p: [m.x, m.y, m.z], h: [1.5, h, 1.5] }); if (m.t <= 0) m.st = 'lift'; } else { const y0 = m.y; m.y += dt * 9; this.shape(SH.weight, { t: 3, p: [m.x, y0, m.z], v: [0, 9, 0], h: [1.5, h, 1.5] }); if (m.y > 34) { m.st = 'off'; m.t = late ? 4 : 9; this.shape(SH.weight, null); } } }
    if (this.t > 95 && !this.final) { this.final = 1; this.pit.t = Math.min(this.pit.t, 3); this.say('final', {}); }
    if (this.final) { this.ring = Math.min(13, this.ring + dt * 0.24); for (const c of this.cars) { const p = this.pos(c.i); if (this.edge(p.x, p.z) < this.ring) { this.hurt(c, 7 * dt, -1, 'The ring of fire'); c.fire = Math.max(c.fire, 0.6); } if (this.t > 170) this.hurt(c, 1.6 * dt, -1, 'The motor got too hot'); } }
  }
  edge(x, z) { const { ax, az, r } = ARENA, a = Math.abs(x) - ax + r, b = Math.abs(z) - az + r; return a > 0 && b > 0 ? r - Math.hypot(a, b) : r - Math.max(a, b); }
  /* How dangerous is a point, some time from now? The bots use this. */
  danger(x, z, dt, skill) {
    const A = ARENA; let d = 0, r = Math.hypot(x, z); if (r < A.pit + 1.6) d += this.pit.want || this.pit.t < 2.5 + dt ? 6 : 0.5; const e = this.edge(x, z); if (e < 2.2) d += 3; if (e < this.ring + 1.5) d += 2.5;
    const p = this.press, q = Math.max(Math.abs(x - A.press.x), Math.abs(z - A.press.z)); if (q < 3.6) d += p.st === 'up' ? (p.t < 1.9 + dt ? 5 : 0.8) : p.st === 'rise' ? 1.5 : 5; else if (q < 4.8 && Math.abs(Math.abs(x - A.press.x) - 3.7) < 1.3 && Math.abs(Math.abs(z - A.press.z) - 3.7) < 1.3) d += 3;
    if (Math.abs(x - A.ball.x) < 2.8) { const om = Math.sqrt(10.5 / A.ball.len) * 1.02, bz = Math.sin(A.ball.amp * Math.cos(om * (this.t + dt))) * A.ball.len; if (Math.abs(z - bz) < 4.2) d += 4; }
    if (Math.hypot(x - A.arm.x, z - A.arm.z) < A.arm.len + 1.3) d += 2.6; for (const v of this.vents) if (Math.hypot(x - v.x, z - v.z) < 3.2 && (v.on ? v.t > dt : v.t < dt + 0.6)) d += 3.5;
    for (const R of A.ramps) { const u = (x - R.x) * Math.cos(R.a), w = Math.abs(z - R.z); if (Math.abs(u) < 4.8 && w < 3.4) d += u < -2 ? 0.2 : 2.2; }
    const m = this.weight; if (m.st !== 'off' && m.st !== 'lift' && Math.max(Math.abs(x - m.x), Math.abs(z - m.z)) < 3.2) d += 5; for (const b of this.barrels) if (b.on && Math.hypot(x - b.x, z - b.z) < 2.6) d += 1.6 * skill; return d;
  }
  bot(c, dt) {
    const a = c.ai, p = this.pos(c.i), I = c.input, skill = c.i === 0 ? 0.7 : this.level.skill; a.think -= dt; a.t -= dt; const live = this.cars.filter(o => o.alive && o.i !== c.i); if (!live.length) { I.gas = 0; I.steer = 0; I.boost = 0; I.brake = 0; return; }
    if (a.think <= 0 || !this.cars[a.tgt] || !this.cars[a.tgt].alive) { a.think = 1.2 + this.rnd() * 2.2; let best = 1e9; for (const o of live) { const q = this.pos(o.i), d = Math.hypot(q.x - p.x, q.z - p.z); let s = c.far ? Math.abs(d - 18) : d; if (c.strong) s -= o.hp * 0.2; s -= (100 - o.hp) * 0.04; if (o.i === 0 && !this.auto) s -= this.level.gang * 20; s += this.rnd() * 9; if (s < best) { best = s; a.tgt = o.i; } } a.skip = this.rnd() > skill * 0.8 + 0.2; }
    const q = this.pos(a.tgt), dx0 = q.x - p.x, dz0 = q.z - p.z, D = Math.hypot(dx0, dz0), lead = Math.min(D / Math.max(7, Math.abs(p.v)), 1.1) * (0.4 + 0.6 * skill), dx = dx0 + q.vx * lead, dz = dz0 + q.vz * lead, err = (x, z) => Math.atan2(x * p.rx + z * p.rz, x * p.fx + z * p.fz);
    I.boost = 0; I.brake = 0; const stop = Math.abs(p.v) < 1.1 && p.g > 1; a.stop = stop ? (a.stop || 0) + dt : 0;
    if (a.mode === 'hunt') {
      const want = err(dx, dz); if (a.stop > 0.35) { a.mode = 'back'; a.t = 0.8 + this.rnd() * 0.9; a.side = Math.abs(want) > 0.3 ? Math.sign(want) : this.rnd() < 0.5 ? -1 : 1; a.stop = 0; }
      if (D < 11 && Math.abs(want) > 2.2 && this.rnd() < c.back * dt * 3) { a.mode = 'ram'; a.t = 2.2; }
      let best = 1e9, pick = want; const h = Math.atan2(p.fz, p.fx), v = Math.max(5, Math.abs(p.v)); for (const o of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4, 2.4, -2.4]) { const g = cl(want, -1.2, 1.2) + o; let s = Math.abs(o) * 1.1; if (!a.skip) for (const T of [0.35, 0.75, 1.2]) { if (T * v > D && Math.abs(o) < 0.1) break; const x = p.x + Math.cos(h + g) * v * T, z = p.z + Math.sin(h + g) * v * T; s += this.danger(x, z, T, skill) * (1.5 - T * 0.6); } if (s < best) { best = s; pick = Math.abs(want) > 1.2 && o === 0 ? want : g; } }
      I.steer = cl(pick * 1.9, -1, 1); I.gas = 1; if (Math.abs(pick) > 1.1 && p.v > 8) I.brake = 1; if (best > 6 && p.v > 6) I.gas = -0.6; if (Math.abs(pick) < 0.16 && D > 6 && D < 22 && c.nitro > 0.35 && best < 1.5) I.boost = 1; if (I.boost === 0 && a.boost && c.nitro > 0.05 && Math.abs(pick) < 0.2) I.boost = 1; a.boost = I.boost;
    } else if (a.mode === 'ram') { const e = err(-dx, -dz); I.gas = -1; I.steer = cl(e * 1.9, -1, 1); if (a.t <= 0 || Math.abs(e) > 1.4 || a.stop > 0.4) { a.mode = 'hunt'; a.stop = -0.4; } }
    else { I.gas = -1; I.steer = -a.side; const e = err(-dx0, -dz0); if (D < 9 && Math.abs(e) < 0.5) { a.mode = 'ram'; a.t = 1.8; } const x = p.x - p.fx * 4, z = p.z - p.fz * 4; if (a.t <= 0 || (a.t < 0.6 && this.danger(x, z, 0.4, skill) > 2.5)) { a.mode = 'hunt'; a.stop = -0.5; } }
  }
  step(dt) {
    this.acc += dt / H; const n = Math.min(16, Math.floor(this.acc / 2) * 2); if (n < 2) return false; this.acc = Math.min(2, this.acc - n); dt = n * H; const run = this.state !== 'ready', w = this.w, P = root.Lab.P; if (run) this.t += dt; w.w.clearHits(); this.hazards(dt);
    for (const c of this.cars) { const I = c.input, q = c.i * 8; if (this.state === 'run' && c.alive && (c.i || this.auto)) this.bot(c, dt); const on = c.alive && run, b = on && I.boost && c.nitro > 0.02 && I.gas > 0; c.boosting = b; if (b) c.nitro = Math.max(0, c.nitro - dt * 0.55); else c.nitro = Math.min(1, c.nitro + dt * 0.055); const hp = 0.6 + 0.4 * c.hp / 100, wh = 0.4 + 0.15 * c.wheels;
      w.In[q] = on ? I.gas : 0; w.In[q + 1] = on ? I.steer : 0; w.In[q + 2] = on ? I.brake : 0; w.In[q + 3] = (b ? 19 : 10) * hp * wh; w.In[q + 4] = (b ? 23 : 15) * (0.75 + 0.25 * hp) * wh; w.In[q + 5] = 1; w.In[q + 6] = run ? 0 : 1;
      const C = w.C, o = c.i * 32; if (!c.alive) { C[o + 25] = 0; const v = Math.hypot(C[o + 3], C[o + 4], C[o + 5]); c.wake = v > 0.25 ? 1.2 : c.wake - dt; let near = c.wake > 0; for (const s of [SH.rock, SH.weight, SH.ball, SH.armA, SH.press]) { const S = w.S, j = s * 16; if (S[j] && Math.hypot(S[j + 1] - C[o], S[j + 3] - C[o + 2]) < (s === SH.armA ? 8.5 : 5) && Math.abs(S[j + 2] - C[o + 1]) < 7) near = true; } if (c.pit && !c.gone && (c.pitT -= dt) < 0) { c.gone = true; for (let i = 0; i < w.n; i++) w.X[(c.i * World.MN + i) * 4 + 1] -= 60; C[o + 1] -= 60; } C[o + 21] = near && !c.gone ? 1 : 0; }
      if (on) for (const d of ARENA.pads) { const p = this.pos(c.i); if (Math.abs(p.x - d.x) < 2.2 && Math.abs(p.z - d.z) < 1.8 && p.fx * Math.cos(d.a) > 0.6 && p.v > 1 && p.v < 21 && p.y < 2.5) { w.w.kick(c.i, Math.cos(d.a) * 45 * dt, 0, 0); if (!(c.padT > this.t)) { this.say('pad', { i: c.i }); } c.padT = this.t + 0.6; } } }
    w.w.step(n, H); if (run) this.rules(dt); return true;
  }
  rules(dt) {
    const w = this.w, C = w.C, HT = w.Hit, P = root.Lab.P;
    for (const c of this.cars) for (let j = 0; j < 8 + World.MS; j++) { const q = (c.i * (8 + World.MS) + j) * 5, J = HT[q]; if (J < 250) continue; const v = HT[q + 4]; if (j < 5) { if (j > c.i) this.say('hit', { a: c.i, b: j, J, v, x: HT[q + 1], y: HT[q + 2], z: HT[q + 3] }); if (J > 600) { c.by = j; c.byT = 5; c.why = null; } } else if (j !== 6 && v > 2.5) { this.say('bump', { a: c.i, kind: j, J, v, x: HT[q + 1], y: HT[q + 2], z: HT[q + 3] }); if (j >= 7 && J > 500) { const s = j - 7; c.why = s === SH.ball ? 'The wrecking ball' : s === SH.press ? 'The press' : s === SH.weight ? 'The steel weight' : s === SH.rock ? 'The steel ball' : s === SH.armA || s === SH.armB ? 'The turning arm' : c.why; } } }
    for (const c of this.cars) {
      const o = c.i * 32; for (const p of w.parts(c.i, dt)) { c.off.push(p); if (p >= P.wheelFL) { c.wheels--; } this.say('off', { i: c.i, part: p }); if (c.alive) this.hurt(c, p >= P.wheelFL ? 8 : 2.2, c.byT > 0 ? c.by : -1); }
      const pl = (C[o + 19] * 0.2 + C[o + 20] * 0.115), k = c.i === 0 && !this.auto ? this.level.dmg : 1; const d = pl - (c.pl || 0); c.pl = pl; if (c.alive) c.burn += d * k; c.byT -= dt; c.fire = Math.max(0, c.fire - dt);
      if (!c.alive) continue; c.hp = Math.max(0, 100 - c.burn); const lost = c.lastHp - c.hp; c.lastHp = c.hp; if (lost > 0 && c.byT > 0 && c.by >= 0) { const b = this.cars[c.by]; b.dealt += lost; b.nitro = Math.min(1, b.nitro + lost * 0.012); }
      const p = this.pos(c.i); c.still = Math.hypot(p.vx, p.vz) < 0.9 && this.state === 'run' ? c.still + dt : Math.max(0, c.still - dt * 4); const pit = p.y < -2.2;
      if (c.hp <= 0 || c.wheels < 2 || pit || c.still > 10) this.out(c, pit ? 'The pit' : c.wheels < 2 ? 'Only one wheel stayed on' : c.still > 10 ? 'The car did not move for 10 seconds' : c.byT > 0 && c.by >= 0 && !c.why ? this.cars[c.by].name : c.why || 'Too much damage', pit);
    }
    const l = this.cars.filter(c => c.alive); if (this.state === 'run' && l.length <= 1) { this.state = 'done'; this.winner = l[0] || this.cars[this.order[this.order.length - 1]]; this.say('win', { i: this.winner.i }); }
  }
  out(c, why, pit) { c.alive = false; c.hp = 0; c.place = this.cars.filter(o => o.alive).length + 1; c.outT = this.t; c.reason = why; c.pit = pit; c.pitT = 1.6; this.order.push(c.i); this.w.C[c.i * 32 + 25] = 0; c.fire = 1e9; c.wake = 2; const by = c.byT > 0 && c.by >= 0 ? c.by : -1; c.koBy = by; if (by >= 0) { this.cars[by].kos++; this.cars[by].nitro = 1; } const p = this.pos(c.i); this.say('out', { i: c.i, by, why, pit, x: p.x, y: p.y, z: p.z }); if (!pit) this.w.w.blast(p.x + p.fx * 1.4, p.y - 0.2, p.z + p.fz * 1.4, 3.2, 5); }
}
const START = [[-25, 0], [25, 0], [-12, 18], [14, 18.5], [-13, -19]].map(p => p);
Object.assign(root.Derby, { Match, DRIVERS, LEVELS, ARENA, SH });
})(typeof window === 'undefined' ? globalThis : window);
