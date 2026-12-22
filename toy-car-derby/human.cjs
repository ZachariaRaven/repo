/* A human-like player: reacts 0.22 s late, looks again only now and then, sees no hazard timers. Use: WASM=<derby.wasm> node human.cjs <level> <first seed> <count> */
const fs = require('fs'); require('../toy-car-lab/engine.js'); require('./world.js'); require('./match.js');
const [, , level = 'normal', seed = 1, count = 10] = process.argv, car = Lab.buildCar(), mod = new WebAssembly.Module(fs.readFileSync(process.env.WASM)), P = [0, 0, 0, 0, 0, 0], T = [], O = [], W = {};
for (let s = +seed; s < +seed + +count; s++) {
  const w = new Derby.World(new WebAssembly.Instance(mod, {}).exports, car), m = new Derby.Match(w, { seed: s, auto: false, material: 'zinc', level }); for (let i = 0; i < 40; i++) m.step(1 / 60); m.start(); const q = []; let tgt = -1, look = 0, rev = 0, slowT = 0, r = s * 7919, rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  while (m.state === 'run' && m.t < 240) { const c = m.cars[0]; if (c.alive) { const p = m.pos(0); look -= 1 / 60; rev -= 1 / 60; if (look < 0 || !m.cars[tgt] || !m.cars[tgt].alive) { look = 1.5 + rnd() * 2.5; let b = 1e9; for (const o of m.cars.slice(1)) if (o.alive) { const a = m.pos(o.i), d = Math.hypot(a.x - p.x, a.z - p.z) + rnd() * 12; if (d < b) { b = d; tgt = o.i; } } }
      const a = m.pos(Math.max(tgt, 1)), dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz) || 1, f = (dx * p.fx + dz * p.fz) / d, l = (dx * p.rx + dz * p.rz) / d; slowT = Math.abs(p.v) < 1 ? slowT + 1 / 60 : 0; if (slowT > 0.7 && rev < -1) { rev = 1.1; slowT = 0; }
      q.push(rev > 0 ? { gas: -1, steer: Math.sign(l) * -0.6, boost: 0, brake: 0 } : { gas: 1, steer: Math.abs(l) < 0.12 && f > 0 ? 0 : cl(f < 0 ? Math.sign(l) : l * 1.8), boost: f > 0.92 && d > 7 && c.nitro > 0.35 ? 1 : 0, brake: 0 }); if (q.length > 13) Object.assign(c.input, q.shift()); }
    m.step(1 / 60); for (const e of m.events.splice(0)) if (e.type === 'out') { W[e.why] = (W[e.why] || 0) + 1; if (e.i === 0) O.push(m.t | 0); } }
  P[m.winner && m.winner.i === 0 ? 1 : m.cars[0].place]++; T.push(m.t | 0);
}
function cl(v) { return Math.max(-1, Math.min(1, v)); }
console.log(level, 'places 1-5:', P.slice(1).join(' '), '| match s', T.sort((a, b) => a - b).join(' '), '| you out at', O.sort((a, b) => a - b).join(' '), '|', JSON.stringify(W));
