/* Toy car stunt: put the solver arrays in WebAssembly memory and use the fast loops. */
(function (root) {
'use strict';
root.Lab.turbo = function (sim, bytes) {
  try {
    const mem = new WebAssembly.Memory({ initial: 16 }), w = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env: { memory: mem } }).exports;
    let at = (w.heap() + 15) & ~15; const P = {};
    const put = (name, src) => { const a = new src.constructor(mem.buffer, at, src.length); a.set(src); P[name] = at; at = (at + src.byteLength + 15) & ~15; return a; };
    if (at + 1e6 < mem.buffer.byteLength) for (const n of ['x', 'v', 'f', 'ba', 'bb', 'k', 'c', 'L', 'L0', 'Fy', 'Y', 'ep', 'wear', 'alive', 'type', 'load', 'kc', 'rest']) sim[n] = put(n, sim[n]);
    else return false;
    put('cell', sim.car.cellN); const whole = put('whole', Uint8Array.from(sim.whole)), sever = sim.sever, nc = sim.car.cells.length;
    sim.sever = function () { sever.call(this); whole.set(this.whole); };
    sim.springs = function () { if (w.springs(this.nb, P.x, P.v, P.f, P.ba, P.bb, P.k, P.c, P.L, P.L0, P.Fy, P.Y, P.ep, P.wear, P.alive, P.type, P.load, this.h, this.mat.eb * this.duct, this.mat.hard)) this.dirty = true; };
    sim.guard = function () { w.guard(nc, P.x, P.f, P.rest, P.cell, P.whole, P.kc); };
    return true;
  } catch (e) { return false; }
};
})(typeof window === 'undefined' ? globalThis : window);
