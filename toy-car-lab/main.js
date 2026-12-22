/* Toy car lab: scene, controls, measurements and replay. */
{
const { MATERIALS, PARTS, TESTS, WHEEL, Sim, buildCar, buildSkin } = Lab, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FLOOR = '#ffc21f', INK = '#17181c';
const car = buildCar(), skin = buildSkin(car);

/* ---------- State ---------- */
const S = { test: TESTS[0], par: {}, mat: 'abs', paint: '#1746d1', view: 'paint', speed: 'auto', mode: 'ready' }; // ready, run, done
TESTS.forEach(t => { S.par[t.id] = {}; t.params.forEach(p => S.par[t.id][p.id] = p.value); });
let sim, rig, simKey = '', used = false, M = null, frames = [], play = null, log = [], still = 0;

/* ---------- Scene ---------- */
const cv = $('view'), ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.NeutralToneMapping; ren.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(FLOOR);
const pm = new THREE.PMREMGenerator(ren); scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.62;
const cam = new THREE.PerspectiveCamera(30, 1, 0.02, 30); cam.position.set(0.44, 0.26, 0.58);
const orb = new THREE.OrbitControls(cam, cv); orb.enableDamping = true; orb.dampingFactor = 0.12; orb.minDistance = 0.18; orb.maxDistance = 3; orb.maxPolarAngle = Math.PI * 0.497; orb.target.set(0, 0.035, 0);
const sun = new THREE.DirectionalLight('#fff4e0', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.0012; sun.shadow.radius = 5; Object.assign(sun.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.1, far: 3 }); scene.add(sun, sun.target);
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/* The floor has a 100 mm grid with 10 mm marks on the centre line. */
const gridTex = canvasTex(1024, 1024, (g, w) => { g.fillStyle = FLOOR; g.fillRect(0, 0, w, w); g.fillStyle = '#eda90c'; g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 5, w); g.fillStyle = '#f5b415'; g.fillRect(0, w / 2 - 1, w, 3); g.fillRect(w / 2 - 1, 0, 3, w); });
gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.repeat.set(60, 60);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: gridTex, toneMapped: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.0006;
scene.fog = new THREE.Fog(FLOOR, 1.6, 4.5);
const shade = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.42, color: '#5a2e00' })); shade.rotation.x = -Math.PI / 2; shade.position.y = -0.0002; shade.receiveShadow = true; scene.add(floor, shade);
const two = { vertexColors: true, side: THREE.DoubleSide };
const looks = [new THREE.MeshPhysicalMaterial({ ...two, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06 }), new THREE.MeshPhysicalMaterial({ ...two, roughness: 0.06, clearcoat: 1 }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.75 }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.25, metalness: 0.9 }), new THREE.MeshStandardMaterial({ ...two, roughness: 0.85 })];
const flat = looks.map(() => new THREE.MeshStandardMaterial({ ...two, roughness: 0.7 }));
const body = new THREE.Mesh(skin.geo, looks); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; scene.add(body);
/* Frame view: one line for each spring. */
const nb = car.beams.length, wire = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false })); wire.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nb * 6), 3)); wire.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nb * 6), 3)); wire.frustumCulled = false; wire.visible = false; scene.add(wire);
/* Load colours: one hue, light to dark. */
const stops = ['#fdf1ee', '#f9b8a9', '#ec5a49', '#b3141b', '#4a0408'].map(c => new THREE.Color(c)), ramp = Array.from({ length: 128 }, (_, i) => { const t = i / 127 * 4, k = Math.min(3, t | 0); return stops[k].clone().lerp(stops[k + 1], t - k); });
$('legend').querySelector('i').style.background = 'linear-gradient(90deg,#fdf1ee,#f9b8a9,#ec5a49,#b3141b,#4a0408)';

/* Tools */
const hazard = canvasTex(256, 256, (g, w) => { g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, w); g.fillStyle = INK; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128 + 64, 0); g.lineTo(i * 128 + 64 + 256, w); g.lineTo(i * 128 + 256, w); g.fill(); } }); hazard.wrapS = hazard.wrapT = THREE.RepeatWrapping;
const TM = { steel: new THREE.MeshStandardMaterial({ color: '#b9bec8', metalness: 0.95, roughness: 0.28 }), dark: new THREE.MeshStandardMaterial({ color: '#2a2c33', roughness: 0.5, metalness: 0.4 }), wall: new THREE.MeshStandardMaterial({ color: '#e9e7e2', roughness: 0.9 }), haz: new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.6 }), table: new THREE.MeshStandardMaterial({ color: '#d7dae0', metalness: 0.7, roughness: 0.4 }), ramp: new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.55 }), red: new THREE.MeshStandardMaterial({ color: '#d8171f', roughness: 0.4 }), clear: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }) };
const tools = new THREE.Group(); scene.add(tools);
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const boxG = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (r, l, z) => { const g = new THREE.CylinderGeometry(r, r, l, 32); return z ? g.rotateX(Math.PI / 2) : g; };
const rulerTex = canvasTex(128, 4096, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = INK; for (let i = 0; i <= 52; i++) { const y = h - i / 5.2 * h / 10; g.fillRect(0, y - 2, i % 10 ? (i % 5 ? 30 : 50) : 128, i % 10 ? 4 : 6); if (i && i % 5 === 0) { g.font = '700 38px Rubik,sans-serif'; g.fillText((i / 10).toFixed(1) + ' m', 14, y + 38); } } });
function buildTools() {
  tools.traverse(o => o.geometry && o.geometry.dispose()); tools.clear(); rig.vis = [];
  for (const c of sim.colliders) {
    if (c.type === 'plane') continue; const g = new THREE.Group();
    if (c.type === 'box') {
      const h = c.half;
      g.add(mesh(boxG(h[0] * 2, h[1] * 2, h[2] * 2), TM[c.look])); if (c.look === 'clear') g.children[0].castShadow = false;
      if (c.look === 'wall') { const s = mesh(boxG(h[0] * 2 + 0.001, 0.016, h[2] * 2 + 0.001), TM.haz, 0, h[1] - 0.02); hazard.repeat.set(6, 1); g.add(s); }
      if (c.look === 'ramp') { for (const s of [-1, 1]) g.add(mesh(boxG(h[0] * 2, 0.0012, 0.006), TM.red, 0, h[1], s * (h[2] - 0.006))); }
      if (c.ram === 1) { g.add(mesh(rod(0.02, 0.6), TM.steel, 0, 0.31), mesh(rod(0.036, 0.6), TM.dark, 0, 0.44), mesh(boxG(h[0] * 1.3, 0.012, h[2] * 1.3), TM.dark, 0, 0.017)); }
      if (c.ram === 2) g.add(mesh(rod(0.009, 0.12), TM.steel, 0, -0.08));
      if (c.ram === 3) g.add(mesh(rod(0.022, 0.09), TM.steel, 0, -0.045), mesh(boxG(0.16, 0.024, 0.12), TM.dark, 0, -0.036));
    } else if (c.type === 'cyl') {
      g.add(mesh(rod(c.r, c.hz * 2, 1), TM.steel));
      if (c.ram === 1) g.add(mesh(boxG(0.016, 0.03, c.hz * 1.7), TM.dark, 0, 0.022), mesh(rod(0.014, 0.6), TM.steel, 0, 0.33), mesh(rod(0.03, 0.6), TM.dark, 0, 0.46));
      if (c.post) for (const s of [-1, 1]) g.add(mesh(boxG(0.022, c.pos[1] + 0.014, 0.008), TM.dark, 0, -(c.pos[1] - 0.014) / 2, s * (c.hz + 0.003)));
    } else { g.add(mesh(new THREE.SphereGeometry(c.r, 48, 32), TM.steel)); }
    tools.add(g); rig.vis.push([g, c]);
  }
  if (rig.grips) { /* two jaws */
    rig.jaws = [1, -1].map(s => { const g = new THREE.Group(), x = s * 0.112; g.add(mesh(boxG(0.034, 0.012, 0.106), TM.steel, x, 0.026), mesh(boxG(0.034, 0.012, 0.106), TM.steel, x, -0.026), mesh(boxG(0.016, 0.066, 0.12), TM.dark, x + s * 0.024, 0), mesh(rod(0.016, 0.12).rotateZ(Math.PI / 2), TM.steel, x + s * 0.09, 0)); g.position.y = rig.y; tools.add(g); const st = mesh(boxG(0.03, rig.y + 0.04, 0.09), TM.dark, x + s * (s > 0 ? 0.2 : 0.14), (rig.y + 0.04) / 2); tools.add(st); return g; });
  }
  if (S.test.id === 'drop') { const r = mesh(boxG(0.05, 5.2, 0.006), [TM.ramp, TM.ramp, TM.ramp, TM.ramp, new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.6 }), TM.ramp], -0.24, 2.6, -0.3); r.material[4].map.flipY = true; tools.add(r); }
}
function toolState() { const a = []; for (const [, c] of rig.vis) a.push(c.pos[0], c.pos[1], c.pos[2]); if (rig.grips) a.push(rig.grips.dx, rig.grips.tw); return a; }
function setTools(a) { rig.vis.forEach(([g, c], i) => { g.position.set(a[3 * i], a[3 * i + 1], a[3 * i + 2]); g.rotation.z = c.rot || 0; }); if (rig.grips) { rig.jaws[0].position.x = a[a.length - 2]; rig.jaws[0].rotation.x = a[a.length - 1]; } }

/* ---------- Prepare, start, stop ---------- */
const fmt = (v, d) => (Math.abs(v) < 1e-9 ? 0 : +v).toLocaleString('en', { maximumFractionDigits: d === undefined ? (Math.abs(v) < 10 ? 1 : 0) : d });
function prepare(repair) {
  const key = [S.mat, $('joint').value, $('temp').value].join(), keep = $('keep').checked && !repair && sim && key === simKey;
  if (!keep) { sim = new Sim(car, { material: S.mat, joint: +$('joint').value, temp: +$('temp').value }); simKey = key; used = false; }
  sim.grab = null; sim.axisY = 0; rig = S.test.setup(sim, S.par[S.test.id]); buildTools();
  S.mode = 'ready'; frames = []; play = null; still = 0; M = { peak: 0, g: 0, lf: 0, hit: -1, free: 0, t0: sim.t, pts: [], bin: 0, binT: sim.t, top: new Float32Array(car.n), end: 0 };
  $('verdict').hidden = true; $('go').textContent = 'Start test'; shown.fill(0); replayUI(); readout(true); frame(rig.watch && 0.1); if (S.tab === 'parts') partList(); drawCurve();
}
/* Aim the camera at the car, but keep the angle that the user selected. */
let lastTest = '';
function frame() {
  const c = sim.center(), t = new THREE.Vector3(c[0], c[1], c[2]), id = S.test.id; if (id === 'crash') t.x += 0.09; if (id === 'press' || id === 'weight') t.y += 0.03; if (id === 'jump') t.x += 0.12;
  const d = t.clone().sub(orb.target); orb.target.copy(t); cam.position.add(d);
  if (id !== lastTest) { const L = { crash: 0.95, jump: 1.25, weight: 0.95, shake: 0.95, pull: 0.95, twist: 0.95, press: 0.9, bend: 0.85 }[id] || 0.8, w = cv.clientWidth / Math.max(1, cv.clientHeight), dir = new THREE.Vector3(id === 'crash' ? -0.35 : 0.62, id === 'press' ? 0.2 : 0.36, 0.9).normalize(); cam.position.copy(t).addScaledVector(dir, L * Math.max(1, 1.45 / w)); lastTest = id; }
}
function start() { if (S.mode === 'run') return finish(true); if (S.mode === 'done' || play) prepare(); if (S.mode !== 'ready') return; S.mode = 'run'; used = true; $('go').textContent = 'Stop test'; $('verdict').hidden = true; sim.shock = 0; }
function finish(stopped) {
  S.mode = 'done'; sim.sever(); if (rig.grips && !rig.free) rig.release(sim); $('go').textContent = 'Start again';
  const lost = sim.parts.filter(p => !p.attached).map(p => p.name), dent = sim.dent(); let k = 'ok', a = 'Passed', b = 'All parts are attached. The shape change is less than 2 mm.';
  if (lost.length) { k = 'fail'; a = lost.length === 1 ? 'Failed: 1 part came off' : `Failed: ${lost.length} parts came off`; b = lost.length > 4 ? lost.slice(0, 4).join(', ') + ` and ${lost.length - 4} more.` : lost.join(', ') + '.'; }
  else if (dent >= 2 || sim.broken) { k = 'dam'; a = 'Damaged'; b = `All parts are attached. The shape changed by ${fmt(dent, 1)} mm.` + (sim.broken ? ` ${sim.broken} joint${sim.broken > 1 ? 's' : ''} broke.` : ''); }
  $('when').textContent = when(sim.t); if (stopped) b = 'You stopped the test. ' + b;
  const v = $('verdict'); v.dataset.k = k; v.children[0].textContent = a; v.children[1].textContent = b; v.hidden = false;
  log.unshift({ test: S.test.name + ' ' + setting(), mat: MATERIALS[S.mat].name, load: fmt(M.peak) + ' ' + unit(), g: fmt(M.g, 0) + ' g', dent: fmt(dent, 1) + ' mm', j: sim.broken, res: k === 'ok' ? 'Passed' : k === 'dam' ? 'Damaged' : `${lost.length} part${lost.length > 1 ? 's' : ''} off` }); logTable(); replayUI(); partList(); drawCurve();
}
const unit = () => S.test.unit || 'N';
const setting = () => S.test.params.slice(0, 2).map(p => { const v = S.par[S.test.id][p.id]; return p.options ? p.options.find(o => o[0] === v)[1].toLowerCase() : v + ('°%'.includes(p.unit[0]) ? '' : ' ') + p.unit; }).join(', ');

/* ---------- Simulation loop ---------- */
function autoSpeed() { if (!rig.impact) return 1; if (M.hit < 0) return S.test.id === 'crash' ? 0.12 : rig.landX ? 0.25 : 1; const a = sim.t - M.hit; return a < 0.04 ? 0.03 : a < 0.12 ? 0.1 : a < 0.3 ? 0.3 : 0.8; }
let real = 1;
function advance(dt) {
  const run = S.mode === 'run', sp = !run ? 1 : S.speed === 'auto' ? autoSpeed() : +S.speed; let left = dt * sp; const want = left, t0 = performance.now();
  if (run && rig.coast && M.hit < 0) { const v = Math.abs(sim.vc[1]) + G * left; while (left > 0.0002 && sim.lowest() > 0.006 + v * left) { sim.coast(left); left = 0; } if (left > 0) { const gap = sim.lowest() - 0.004, q = Math.min(left, gap / (v + 0.1)); if (q > 0.0005) { sim.coast(q); left -= q; } } }
  const h = sim.h; let n = left <= 0 ? 0 : Math.round(left / h) || 1, i = 0;
  for (; i < n; i++) {
    if (run && rig.run) rig.run(sim, h); sim.step();
    if (run) {
      const L = rig.load(sim); M.lf += (L - M.lf) * Math.min(1, h / 0.0004); if (M.lf > M.peak) M.peak = M.lf; if (sim.shock > M.g && sim.t - M.t0 > 0.002) M.g = sim.shock; if (M.lf > M.bin) M.bin = M.lf;
      if (rig.impact && M.hit < 0) { if (L < rig.limit) M.free += h; else { if (!rig.landX || (M.free > 0.02 && sim.center()[0] > rig.landX)) M.hit = sim.t; M.free = 0; } }
      if (sim.t - M.binT > 0.0005) { M.pts.push([sim.t, rig.xy ? 0 : 0, M.bin, S.test.xy ? rig.d * (S.test.id === 'twist' ? 180 / Math.PI : 1000) : 0, rig.phase]); M.bin = 0; M.binT = sim.t; }
      const a = sim.t - M.hit; if (rig.done || (rig.impact && ((M.hit >= 0 && (a > 1.2 || (a > 0.35 && sim.steps % 200 === 0 && sim.energy() < 0.0008 * sim.mat.mass))) || sim.t - M.t0 > 6))) { i++; finish(); break; }
    }
    if ((i & 15) === 15 && performance.now() - t0 > 20) { i++; break; }
  }
  if (run) real += ((want - left + i * h) / dt - real) * 0.1;
  if (sim.dirty) sim.sever();
}
const G = Lab.G, shown = new Float32Array(car.n), dmg = new Float32Array(car.n);
function snap() { const x = new Float32Array(sim.x); return { x, s: Uint8Array.from(shown, v => Math.min(1, v) * 255), d: Uint8Array.from(sim.damage, v => Math.min(1, v) * 255), tools: toolState(), t: sim.t, L: M.lf, i: M.pts.length }; }

/* ---------- Picture ---------- */
let bx = null;
function show(x, s, d) {
  skin.update(x); const v = S.view, heat = v === 'load' || v === 'peak' || v === 'damage'; body.visible = v !== 'frame'; wire.visible = v === 'frame';
  if (heat) { skin.heat(v === 'load' ? s : v === 'peak' ? M.top : d, ramp); body.material = flat; } else if (body.material !== looks) { skin.paint(); body.material = looks; }
  if (v === 'frame') { const p = wire.geometry.attributes.position, c = wire.geometry.attributes.color; car.beams.forEach((b, i) => { const a = 3 * b.a, e = 3 * b.b, o = 6 * i, l = Math.hypot(x[a] - x[e], x[a + 1] - x[e + 1], x[a + 2] - x[e + 2]), on = sim.alive[i] && l < b.L * 2 + 0.01; for (let k = 0; k < 3; k++) { p.array[o + k] = x[a + k]; p.array[o + 3 + k] = on ? x[e + k] : x[a + k]; } const q = Math.min(1, Math.max(s[b.a], s[b.b])), r = 0.02 + 0.75 * q, g = 0.02 * (1 - q), u = 0.03 * (1 - q); for (let k = 0; k < 2; k++) { c.array[o + 3 * k] = r; c.array[o + 3 * k + 1] = g; c.array[o + 3 * k + 2] = u; } }); p.needsUpdate = c.needsUpdate = true; }
}
const tmpS = new Float32Array(car.n), tmpD = new Float32Array(car.n);
function showFrame(k) { const f = frames[k]; for (let i = 0; i < car.n; i++) { tmpS[i] = f.s[i] / 255; tmpD[i] = f.d[i] / 255; } show(f.x, tmpS, tmpD); setTools(f.tools); $('when').textContent = when(f.t); drawCurve(f); return f; }
const when = t => rig.impact && M.hit >= 0 ? fmt((t - M.hit) * 1000, 0) + ' ms' : fmt(t - M.t0, 2) + ' s';
let last = performance.now(), size = '', tick = 0;
const goal = new THREE.Vector3();
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.04, (now - last) / 1000) || 0.016; last = now; tick++;
  const w = cv.clientWidth, h = cv.clientHeight; if (size !== w + ',' + h && w && h) { size = w + ',' + h; ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); drawCurve(); }
  let c;
  if (play) { if (play.on) { play.k += dt * 40; if (play.k >= frames.length - 1) { play.k = frames.length - 1; play.on = false; replayUI(); } $('scrub').value = play.k; } const f = showFrame(play.k | 0); c = chassisAt(f.x); }
  else {
    const awake = S.mode === 'run' || (S.mode === 'done' && (sim.grab || still < 0.6)) || sim.grab;
    if (awake) {
      const t = sim.t; advance(dt); const fade = Math.exp(-(sim.t - t) / (rig.impact ? 0.004 : 0.03)); for (let i = 0; i < car.n; i++) { shown[i] = Math.max(sim.stress[i], shown[i] * fade); if (S.mode !== 'ready' && shown[i] > M.top[i]) M.top[i] = Math.min(1, shown[i]); } sim.stress.fill(0);
      if (S.mode === 'run') { if (frames.length < 1500) frames.push(snap()); } else if (S.mode === 'done') still = sim.energy() < 0.0005 && !sim.grab ? still + dt : 0;
    }
    show(sim.x, shown, sim.damage); setTools(toolState()); c = sim.center();
    if (awake && tick % 4 === 0) { readout(); if (S.tab === 'parts') partList(); if (S.mode === 'run') drawCurve(); }
  }
  if (S.mode !== 'ready' && (rig.coast || rig.landX || S.test.id === 'crash')) { goal.set(c[0], Math.max(0.03, c[1]), c[2]); if (S.test.id === 'crash') goal.x += 0.05; const k = rig.coast && M.hit < 0 ? 1 : 1 - Math.exp(-dt * 18); goal.sub(orb.target).multiplyScalar(k); orb.target.add(goal); cam.position.add(goal); }
  if (S.mode !== 'ready' && rig.watch && !play) { const b = rig.watch.pos; orb.target.y += (0.045 + (M.hit < 0 ? Math.min(0.12, b[1] * 0.12) : 0) - orb.target.y) * 0.1; }
  orb.update(); if (cam.position.y < 0.012) cam.position.y = 0.012;
  sun.target.position.copy(orb.target); sun.position.copy(orb.target).add(sunOff); ren.render(scene, cam);
}
const sunOff = new THREE.Vector3(-0.35, 1.1, 0.55);
function chassisAt(x) { let a = 0, b = 0, c = 0; for (const i of sim.chassis) { a += x[3 * i]; b += x[3 * i + 1]; c += x[3 * i + 2]; } const n = sim.chassis.length; return [a / n, b / n, c / n]; }

/* ---------- Results ---------- */
const put = (id, v, u) => { $(id).innerHTML = v + ' <small>' + u + '</small>'; };
function readout(zero) {
  $('loadname').textContent = S.test.load; put('n-load', fmt(S.mode === 'run' ? M.lf : 0), unit()); put('n-peak', fmt(M.peak), unit()); put('n-g', fmt(M.g, 0), 'g'); put('n-dent', fmt(sim.dent(), 1), 'mm');
  put('n-join', sim.broken, 'of ' + car.beams.filter(b => b.type === 1).length); if (S.mode === 'run') $('when').textContent = 'Speed ' + (real >= 0.095 ? fmt(real, 1) : fmt(real, 2)) + '×'; else if (zero) $('when').textContent = '';
}
function partList() { $('parts').innerHTML = sim.parts.map(p => { const v = Math.round(p.joints * 100); return `<li${p.attached ? '' : ' data-off'}><span>${p.name}</span><b>${p.attached ? v + '%' : 'Came off'}</b><u><s style="width:${p.attached ? v : 100}%"></s></u></li>`; }).join(''); }
function logTable() { $('nolog').hidden = !!log.length; $('log').hidden = !log.length; $('copy').hidden = !(log.length && S.tab === 'log'); $('log').tBodies[0].innerHTML = log.map(r => `<tr>${[r.test, r.mat, r.load, r.g, r.dent, r.j, r.res].map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join(''); }
function replayUI() { const on = S.mode === 'done' && frames.length > 2; $('play').disabled = $('scrub').disabled = !on; $('scrub').max = Math.max(1, frames.length - 1); $('play').textContent = play && play.on ? 'Pause' : 'Replay'; if (!play) $('scrub').value = on ? frames.length - 1 : 0; }

/* Load curve: one line, with a pointer readout. */
const cu = $('curve'), gx = cu.getContext('2d'); let geom = null;
function drawCurve(at) {
  const w = cu.clientWidth, h = cu.clientHeight; if (!w || !M) return; const r = Math.min(devicePixelRatio, 2); if (cu.width !== Math.round(w * r) || cu.height !== Math.round(h * r)) { cu.width = Math.round(w * r); cu.height = Math.round(h * r); }
  gx.setTransform(r, 0, 0, r, 0, 0); gx.clearRect(0, 0, w, h); gx.font = '13px Rubik,system-ui,sans-serif'; const xy = S.test.xy, xu = S.test.xu || 'mm'; geom = null;
  const all = M.pts, l = 50, b = 22, t = 24, R = w - 12, B = h - b; gx.fillStyle = '#5a5c66';
  if (all.length < 2) { gx.fillText('Start the test to see the load curve.', 0, 24); return; }
  let P, x0, x1, name;
  if (xy) { P = all.filter(p => p[4] === 'load' || p[4] === 'hold' || p[4] === 'back').map(p => [p[3], p[2], p[0]]); x0 = 0; x1 = Math.max(1, ...P.map(p => p[0])); name = `${xy} (${xu})`; }
  else if (rig.impact) { const z = M.hit >= 0 ? M.hit : sim.t; P = all.filter(p => p[0] > z - 0.012 && p[0] < z + 0.15).map(p => [(p[0] - z) * 1000, p[1 + 1], p[0]]); x0 = -10; x1 = 150; name = 'Time after contact (ms)'; }
  else { P = all.map(p => [p[0] - M.t0, p[2], p[0]]); x0 = 0; x1 = Math.max(0.5, P[P.length - 1][0]); name = 'Time (s)'; }
  if (P.length < 2) { gx.fillText('The tool has not touched the car.', 0, 24); return; }
  let top = 0; for (const p of P) if (p[1] > top) top = p[1]; const nice = v => { const e = 10 ** Math.floor(Math.log10(v)), m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e; }, sy = nice(Math.max(top, 1) / 3), Y = Math.ceil(top * 1.02 / sy) * sy || sy, sx = nice((x1 - x0) / (w < 420 ? 4 : 6));
  const X = v => l + (v - x0) / (x1 - x0) * (R - l), Yp = v => B - v / Y * (B - t);
  gx.lineWidth = 1; gx.textAlign = 'right'; gx.textBaseline = 'middle'; for (let v = 0; v <= Y + 1e-9; v += sy) { gx.strokeStyle = v ? '#e6e7eb' : '#9a9ca6'; gx.beginPath(); gx.moveTo(l, Math.round(Yp(v)) + 0.5); gx.lineTo(R, Math.round(Yp(v)) + 0.5); gx.stroke(); gx.fillText(fmt(v), l - 8, Yp(v)); }
  gx.textBaseline = 'alphabetic'; gx.fillText(name, R, 13); gx.textAlign = 'left'; gx.fillText(`${S.test.load} (${unit()})`, 0, 13); gx.textAlign = 'center'; for (let v = Math.ceil(x0 / sx) * sx; v <= x1; v += sx) gx.fillText(fmt(v), X(v), h - 3);
  gx.textAlign = 'left'; gx.strokeStyle = '#1746d1'; gx.lineWidth = 2; gx.lineJoin = 'round'; gx.beginPath(); P.forEach((p, i) => i ? gx.lineTo(X(p[0]), Yp(p[1])) : gx.moveTo(X(p[0]), Yp(p[1]))); gx.stroke(); geom = { P, X, Yp, l, R, B, t, xy, xu };
  if (at && at.t !== undefined) { let q = P[0]; for (const p of P) { if (p[2] > at.t) break; q = p; } cross(q); }
}
function cross(p) { const { X, Yp, B, t } = geom; gx.strokeStyle = '#17181c'; gx.lineWidth = 1; gx.beginPath(); gx.moveTo(X(p[0]), t); gx.lineTo(X(p[0]), B); gx.stroke(); gx.fillStyle = '#fff'; gx.beginPath(); gx.arc(X(p[0]), Yp(p[1]), 6, 0, 7); gx.fill(); gx.fillStyle = '#1746d1'; gx.beginPath(); gx.arc(X(p[0]), Yp(p[1]), 4, 0, 7); gx.fill(); }
cu.addEventListener('pointermove', e => { if (!geom || S.mode === 'run') return; const x = e.offsetX; let q = null, d = 1e9; for (const p of geom.P) { const k = Math.abs(geom.X(p[0]) - x); if (k < d) { d = k; q = p; } } drawCurve(); if (!geom) return; cross(q); const tip = $('tip'); tip.hidden = false; tip.textContent = `${fmt(q[1])} ${unit()} at ${fmt(q[0], 1)} ${geom.xy ? geom.xu : rig.impact ? 'ms' : 's'}`; const tw = tip.offsetWidth, px = geom.X(q[0]); tip.style.left = (px + 12 + tw > cu.clientWidth ? px - tw - 12 : px + 12) + 'px'; tip.style.top = '8px'; });
cu.addEventListener('pointerleave', () => { $('tip').hidden = true; drawCurve(); });

/* ---------- Pull by hand ---------- */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new THREE.Vector3(), aim = e => { const r = cv.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ptr, cam); };
cv.addEventListener('pointerdown', e => {
  if ($('hand').getAttribute('aria-pressed') !== 'true' || S.mode === 'run' || play || !e.isPrimary || e.button) return; if (S.mode === 'ready' && S.test.id !== 'crash' && sim.lowest() > 0.02) return;
  aim(e); const was = body.visible; body.visible = true; const h = ray.intersectObject(body)[0]; body.visible = was; if (!h) return; let n = 0, d = 1e9; for (let i = 0; i < car.n; i++) { const q = Math.hypot(sim.x[3 * i] - h.point.x, sim.x[3 * i + 1] - h.point.y, sim.x[3 * i + 2] - h.point.z); if (q < d) { d = q; n = i; } }
  sim.grab = { node: n, target: [sim.x[3 * n], sim.x[3 * n + 1], sim.x[3 * n + 2]] }; used = true; still = 0; orb.enabled = false; plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()).negate(), h.point); cv.setPointerCapture(e.pointerId);
  if (S.mode === 'ready') S.byHand = true; e.stopImmediatePropagation();
}, true);
cv.addEventListener('pointermove', e => { if (!sim.grab) return; aim(e); if (ray.ray.intersectPlane(plane, hitP)) sim.grab.target = [hitP.x, Math.max(0.005, hitP.y), hitP.z]; });
const drop = () => { if (!sim.grab) return; sim.grab = null; orb.enabled = true; still = 0; if (S.byHand) { S.byHand = false; S.mode = 'done'; $('go').textContent = 'Start test'; } };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

/* ---------- Controls ---------- */
const CARP = 'M6 26h4a5 5 0 0 1 10 0h8a5 5 0 0 1 10 0h3v-6l-9-2-6-6H15l-4 6-5 2z', small = (t, extra) => `<g transform="${t}"><path d="${CARP}"/></g>${extra}`;
const ICON = { drop: small('translate(9 -4) scale(.6) rotate(20 24 18)', '<path d="M3 32h40M24 17v9m-4-4 4 4 4-4"/>'), crash: small('translate(-3 8) scale(.75)', '<path d="M34 4v28h8V4zM34 12l8-6M34 21l8-6M34 30l8-6"/>'), press: small('translate(4 13) scale(.75)', '<path d="M8 12h30M23 2v10M3 33h40"/>'), weight: small('translate(4 13) scale(.75)', '<circle cx="22" cy="7" r="5"/><path d="M3 33h40"/>'), bend: '<path d="M3 16q20-14 40 0v7q-20-14-40 0z"/><path d="M23 32V19m-4 4 4-4 4 4"/><circle cx="7" cy="7" r="3"/><circle cx="39" cy="7" r="3"/>', twist: '<path d="M4 10h38M4 26h38M4 10v16M42 10v16M14 10l18 16M24 10l14 12M8 14l14 12"/>', pull: '<path d="M15 11h16v13H15zM11 17.500H3m4-4-4 4 4 4M35 17.500h8m-4-4 4 4-4 4"/>', shake: small('translate(4 2) scale(.75)', '<path d="M6 25h34M12 30l3 3 4-4 4 4 4-4 4 4 3-3"/>'), jump: small('translate(14 -6) scale(.62) rotate(-18 24 18)', '<path d="M3 32h40M3 32 22 21v11"/>') };
$('tests').innerHTML = TESTS.map(t => `<button data-t="${t.id}"><svg viewBox="0 0 46 36" aria-hidden="true">${ICON[t.id]}</svg>${t.name}</button>`).join('');
$('mats').innerHTML = Object.entries(MATERIALS).map(([k, m]) => `<button data-m="${k}">${m.name}</button>`).join('');
const PAINT = [['#1746d1', 'Blue'], ['#d8171f', 'Red'], ['#0c8a5f', 'Green'], ['#f2f1ec', 'White'], ['#2b2d34', 'Black']]; $('paints').innerHTML = PAINT.map(p => `<button data-p="${p[0]}" style="--c:${p[0]}" aria-label="${p[1]}"></button>`).join('');
const VIEWS = [['paint', 'Paint'], ['load', 'Stress'], ['peak', 'Peak stress'], ['damage', 'Damage'], ['frame', 'Frame']], SPEEDS = [['auto', 'Auto'], ['1', '1×'], ['0.1', '1/10'], ['0.02', '1/50']];
$('views').innerHTML = VIEWS.map(v => `<button data-v="${v[0]}">${v[1]}</button>`).join(''); $('speeds').innerHTML = SPEEDS.map(v => `<button data-s="${v[0]}"${v[0] === 'auto' ? ' title="Slow motion starts at the impact"' : ''}>${v[1]}</button>`).join('');
const press = (box, key, val) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === String(val)));
function pickTest(id) {
  S.test = TESTS.find(t => t.id === id); press($('tests'), 't', id); $('say').textContent = S.test.say; const P = S.par[id];
  $('params').innerHTML = S.test.params.map(p => p.options ? `<div class="row"><label for="p-${p.id}">${p.label}</label><select id="p-${p.id}">${p.options.map(o => `<option value="${o[0]}"${o[0] === P[p.id] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></div>` : `<div class="row"><label for="p-${p.id}">${p.label}</label><output id="o-${p.id}"></output><input type="range" id="p-${p.id}" min="${p.min}" max="${p.max}" step="${p.step}" value="${P[p.id]}"></div>`).join('');
  S.test.params.forEach(p => { const e = $('p-' + p.id), out = $('o-' + p.id), say = () => { if (out) out.textContent = fmt(P[p.id], 1) + ('°%'.includes(p.unit[0]) ? '' : ' ') + p.unit + (p.unit === 'N' ? ` (${fmt(P[p.id] / G, 0)} kg)` : ''); }; say(); e.addEventListener('input', () => { P[p.id] = p.options ? e.value : +e.value; say(); prepare(); }); }); prepare();
}
const labels = () => { $('jointO').textContent = fmt($('joint').value * 100, 0) + '%'; $('tempO').textContent = $('temp').value.replace('-', '−') + ' °C'; $('matnote').textContent = MATERIALS[S.mat].note + ` The car mass is ${fmt(MATERIALS[S.mat].mass * 1000, 0)} g.`; };
const on = (id, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) fn(b); });
on('tests', b => pickTest(b.dataset.t)); on('mats', b => { S.mat = b.dataset.m; press($('mats'), 'm', S.mat); labels(); prepare(); });
on('paints', b => { S.paint = b.dataset.p; press($('paints'), 'p', S.paint); skin.setPaint(S.paint); if (body.material === looks) skin.paint(); });
const NOTE = { load: ['Stress now', 'Yield, 100%'], peak: ['Highest stress in this test', 'Yield, 100%'], damage: ['Damage that stays', 'Break, 100%'], frame: ['Stress in the springs', 'Yield, 100%'] };
on('views', b => { S.view = b.dataset.v; press($('views'), 'v', S.view); const n = NOTE[S.view]; $('legend').hidden = !n; if (n) { $('legend').firstElementChild.textContent = n[0]; $('legmax').textContent = n[1]; $('legend').querySelector('i').style.background = S.view === 'frame' ? 'linear-gradient(90deg,#28282f,#e2001a)' : 'linear-gradient(90deg,#fdf1ee,#f9b8a9,#ec5a49,#b3141b,#4a0408)'; } });
on('speeds', b => { S.speed = b.dataset.s; press($('speeds'), 's', S.speed); });
for (const id of ['joint', 'temp']) $(id).addEventListener('input', () => { labels(); prepare(); });
$('go').addEventListener('click', start); $('fix').addEventListener('click', () => prepare(true)); $('hand').addEventListener('click', () => $('hand').setAttribute('aria-pressed', $('hand').getAttribute('aria-pressed') !== 'true'));
$('play').addEventListener('click', () => { if (play && play.on) play.on = false; else play = { on: true, k: play && play.k < frames.length - 2 ? play.k : 0 }; replayUI(); });
$('scrub').addEventListener('input', () => { play = { on: false, k: +$('scrub').value }; replayUI(); });
S.tab = 'curve'; ['curve', 'parts', 'log'].forEach(t => $('t-' + t).addEventListener('click', () => { S.tab = t; ['curve', 'parts', 'log'].forEach(q => { $('t-' + q).setAttribute('aria-selected', q === t); $('p-' + q).hidden = q !== t; }); if (t === 'parts') partList(); logTable(); drawCurve(); }));
$('copy').addEventListener('click', async () => { const txt = [['Test', 'Material', 'Peak load', 'Peak shock', 'Shape change', 'Broken joints', 'Result'], ...log.map(r => [r.test, r.mat, r.load, r.g, r.dent, r.j, r.res])].map(r => r.join('\t')).join('\n'); let ok = true; try { await navigator.clipboard.writeText(txt); } catch { const a = document.createElement('textarea'); a.value = txt; document.body.append(a); a.select(); ok = document.execCommand('copy'); a.remove(); } $('copy').textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => $('copy').textContent = 'Copy log', 1500); });
addEventListener('keydown', e => { if (e.target.closest('input,select,button,summary,textarea')) return; if (e.key === ' ') { e.preventDefault(); start(); } if (e.key === 'r') prepare(true); });

skin.setPaint(S.paint); skin.paint(); press($('mats'), 'm', S.mat); press($('paints'), 'p', S.paint); press($('views'), 'v', 'paint'); press($('speeds'), 's', 'auto'); labels(); pickTest('drop'); requestAnimationFrame(loop);
const dbg = { S, get sim() { return sim; }, get M() { return M; }, get frames() { return frames; }, prepare, start, cam, orb }; window.labState = dbg;
}
