/* A driver with the limits of a person: 0.2 s reaction time and on/off keys.
   Use: WASM=<springs.wasm> node human.cjs <course> <car> <careful|reckless> */
const fs = require('fs'); require('../toy-car-lab/engine.js'); require('./turbo.js'); require('./drive.js');
const [, , course, car, style, raw] = process.argv, g = new Stunt.Game(course, car, { help: !raw, wasm: process.env.WASM && fs.readFileSync(process.env.WASM) }), log = [], line = [], { mad, dot } = Stunt;
for (let i = 0; i < 20; i++) g.advance(1 / 60); g.start(); let last = 0, slow = 0, rev = 0, steps = 0, wall = Date.now();
while (g.state === 'run' && g.time < 48 && Date.now() - wall < 26000) {
  g.pilot(style === 'careful'); const p = g.input, q = g.course.path[g.idx], off = dot(mad(g.com, q.p, -1), q.r), vel = (off - last) / 0.01; last = off; let to = 0;
  for (const o of g.course.things) if (o.kind === 'block' && o.s - q.s > -0.12 && o.s - q.s < 0.6) { to = dot(mad(o.pos, g.course.path[Math.round(o.s / 0.05)].p, -1), q.r) > 0 ? -0.13 : 0.13; break; }
  const e = to - off - vel * 0.12, gas = style === 'reckless' || p.gas > 0.5; line.push({ s: Math.abs(e) > 0.035 ? Math.sign(e) : 0, g: gas ? 1 : 0, b: style !== 'reckless' && p.brake > 0.5 ? 1 : 0 });
  const d = line.length > 12 ? line.shift() : { s: 0, g: 0, b: 0 }; slow = d.g && Math.abs(g.speed) < 0.12 ? slow + 1 : 0; if (slow > 25) { rev = 30; slow = 0; log.push('reverse@' + q.s.toFixed(1)); } if (rev > 0) { rev--; d.g = 0; d.b = 1; d.s = 0; }
  g.input.steer = d.s; g.input.gas = d.g; g.input.brake = d.b; const before = g.damage; g.advance(0.01); if (g.damage - before > 4) log.push(`+${(g.damage - before).toFixed(0)}%@${q.s.toFixed(1)}`);
  for (const e of g.events.splice(0)) if (e.type === 'back' || e.type === 'lost') log.push(e.type === 'back' ? `fell@${e.at.toFixed(1)}` : `lost ${e.name}@${g.course.path[g.idx].s.toFixed(1)}`);
}
console.log(`${course} ${car} ${style}: ${g.state} ${(g.time / 0.6).toFixed(0)}s real, damage ${g.damage.toFixed(0)}%, stars ${g.stars()}, falls ${g.falls}, at ${g.course.path[g.idx].s.toFixed(1)}/${g.course.length.toFixed(0)} ${log.slice(0, 14).join(' ')}`);
