/* Toy car stunt: graphics, camera, controls, sound and screens. The rules are in drive.js. */
{
const { Game, COURSES, CARS, mad, dot } = Stunt, { P, buildCar, buildSkin } = Lab, $ = id => document.getElementById(id), V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const FLOOR = '#ffc21f', INK = '#17181c', BLUE = '#1746d1', RED = '#d8171f', PACE = 0.6; /* test time runs at 60%, so that a small car feels like a large car */
const phone = matchMedia('(pointer:coarse)').matches;
const store = { get() { try { return JSON.parse(localStorage.getItem('toy-car-stunt')) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem('toy-car-stunt', JSON.stringify(o)); } catch { /* the game works without saved results */ } } };
const saved = Object.assign({ best: {}, car: 'abs', paint: BLUE, course: 'first', sound: true, help: true }, store.get());
if (!CARS[saved.car]) saved.car = 'abs'; if (!COURSES.some(c => c.id === saved.course)) saved.course = 'first';
const wasm = window.STUNT_WASM ? Uint8Array.from(atob(STUNT_WASM), c => c.charCodeAt(0)) : null;

/* ---------- Scene ---------- */
const cv = $('view'), ren = new THREE.WebGLRenderer({ canvas: cv, antialias: !phone || devicePixelRatio < 2.5, powerPreference: 'high-performance' }); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.NeutralToneMapping; ren.toneMappingExposure = 1.05;
let ratio = Math.min(devicePixelRatio, phone ? 1.75 : 2);
const scene = new THREE.Scene(); scene.background = new THREE.Color(FLOOR); scene.fog = new THREE.Fog(FLOOR, 3, 8.5);
const pm = new THREE.PMREMGenerator(ren); scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.8; scene.add(new THREE.HemisphereLight('#ffffff', '#ffd27a', 0.75));
const cam = new THREE.PerspectiveCamera(50, 1, 0.03, 20), sun = new THREE.DirectionalLight('#fff4e0', 1.9); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.002; sun.shadow.radius = 4; Object.assign(sun.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 0.1, far: 5 }); scene.add(sun, sun.target);
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const grid = tex(512, 512, (g, w) => { g.fillStyle = FLOOR; g.fillRect(0, 0, w, w); g.fillStyle = '#eda90c'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, w); g.fillStyle = '#f5b415'; g.fillRect(0, w / 2, w, 2); g.fillRect(w / 2, 0, 2, w); }); grid.repeat.set(160, 160);
const stripe = tex(128, 128, (g, w) => { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, w); g.fillStyle = RED; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w + w / 2, 0); g.lineTo(i * w + w * 1.5, w); g.lineTo(i * w + w, w); g.fill(); } });
const checker = tex(64, 64, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = INK; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); });
const std = o => new THREE.MeshStandardMaterial(o), MT = { steel: std({ color: '#b9bec8', metalness: 0.95, roughness: 0.26 }), ink: std({ color: '#2a2c33', roughness: 0.55 }), red: std({ color: RED, roughness: 0.4 }), white: std({ color: '#f7f6f2', roughness: 0.55 }), blue: std({ color: BLUE, roughness: 0.4 }), stripe: std({ map: stripe, roughness: 0.5 }), check: std({ map: checker, roughness: 0.6, side: THREE.DoubleSide }), amber: std({ color: '#ff8a1f', roughness: 0.45 }) };
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ map: grid, toneMapped: false })), shade = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.32, color: '#5a2e00' })); floor.rotation.x = shade.rotation.x = -Math.PI / 2; shade.receiveShadow = true; scene.add(floor, shade);

/* Car */
const car = buildCar(), skin = buildSkin(car, phone ? 0.6 : 1), two = { vertexColors: true, side: THREE.DoubleSide }, gloss = phone ? std({ ...two, roughness: 0.25 }) : new THREE.MeshPhysicalMaterial({ ...two, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06 });
const body = new THREE.Mesh(skin.geo, [gloss, std({ ...two, roughness: 0.06 }), std({ ...two, roughness: 0.75 }), std({ ...two, roughness: 0.25, metalness: 0.9 }), std({ ...two, roughness: 0.85 })]); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; scene.add(body);

/* A simple shadow, for devices that are too slow for the real shadow. */
const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(64, 64, g => { const k = g.createRadialGradient(32, 32, 6, 32, 32, 32); k.addColorStop(0, 'rgba(20,18,30,.55)'); k.addColorStop(1, 'rgba(20,18,30,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); }) })); blob.visible = false; blob.matrixAutoUpdate = false; scene.add(blob);
function blobShadow() { const q = g.course.path[g.idx], h = dot(mad(g.com, q.p, -1), q.n); blob.visible = !ren.shadowMap.enabled && q.solid && h > 0 && h < 0.3; if (!blob.visible) return; const X = mad(g.F.X, q.n, -dot(g.F.X, q.n)), l = Math.hypot(...X) || 1, x = X.map(v => v / l), z = Stunt.cross(x, q.n), p = mad(mad(g.com, q.n, -h + 0.003), [0, 0, 0], 0); blob.matrix.makeBasis(V3(x), V3(q.n), V3(z)).setPosition(p[0], p[1], p[2]); blob.matrixWorldNeedsUpdate = true; }

/* ---------- Track picture ---------- */
let world = null, movers = [], gates = [];
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; }, box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (r, l) => new THREE.CylinderGeometry(r, r, l, 20);
const frameOf = (p, A) => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.makeBasis(V3(A.t || A[0]), V3(A.n || A[1]), V3(A.r || A[2])).setPosition(p[0], p[1], p[2]); return g; };
function ribbon(path) {
  const pos = [], col = [], C = { road: new THREE.Color('#dcdbd6'), boost: new THREE.Color('#2f62ff'), bar: new THREE.Color('#ffffff'), narrow: new THREE.Color('#ff8a1f'), loop: new THREE.Color('#dcdbd6'), under: new THREE.Color('#c9ccd4'), red: new THREE.Color(RED), white: new THREE.Color('#ffffff'), line: new THREE.Color('#a9acb8') };
  const quad = (a, b, c, d, k) => { for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); col.push(k.r, k.g, k.b); } };
  const cross = (q, p) => { const w = q.w / 2, e = 0.014, h = 0.024, l = q.rail ? [[-w - e, -0.04], [-w - e, h], [-w, h], [-w, 0], [w, 0], [w, h], [w + e, h], [w + e, -0.04]] : [[-w, -0.04], [-w, -0.04], [-w, 0], [-w, 0], [w, 0], [w, 0], [w, -0.04], [w, -0.04]]; return l.map(([r, n]) => mad(p, q.r, r, q.n, n)); };
  for (let i = 0; i < path.length; i++) {
    const q = path[i], n = path[i + 1]; if (!q.solid || q.thing) continue; const ds = n ? n.s - q.s : 0.05, e = mad(q.p, q.t, ds), join = n && n.solid && !n.thing && Math.hypot(...mad(n.p, e, -1)) < 0.012 && n.w === q.w && n.rail === q.rail;
    const A = cross(q, q.p), B = join ? cross(n, n.p) : cross(q, e), rail = (i >> 2) & 1 ? C.red : C.white, k = q.col === 'boost' ? (Math.floor(q.s / 0.1) & 1 ? C.boost : C.bar) : C[q.col] || C.road;
    for (let j = 0; j < 7; j++) quad(A[j], A[j + 1], B[j + 1], B[j], j === 3 ? k : q.rail ? rail : k); quad(A[7], A[0], B[0], B[7], C.under);
    if (q.col !== 'boost' && q.col !== 'narrow' && (i & 3) < 2 && q.w > 0.3) { const f = (Q, p, r) => mad(p, Q.r, r, Q.n, 0.0008), Q2 = join ? n : q, p2 = join ? n.p : e; quad(f(q, q.p, -0.005), f(q, q.p, 0.005), f(Q2, p2, 0.005), f(Q2, p2, -0.005), C.line); }
    const prev = path[i - 1]; if (!prev || !prev.solid || prev.thing || Math.hypot(...mad(q.p, mad(prev.p, prev.t, q.s - prev.s), -1)) > 0.012) quad(A[0], A[3], A[4], A[7], C.under); if (!join) quad(B[7], B[4], B[3], B[0], C.under);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, std({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}
function buildWorld(c, fy) {
  if (world) { world.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(world); } world = new THREE.Group(); movers = []; gates = []; floor.position.y = fy - 0.001; shade.position.y = fy; world.add(ribbon(c.path));
  /* legs */
  const legs = []; let ls = -9; for (const q of c.path) if (q.solid && q.zone.name !== 'loop' && q.s - ls > 0.9 && Math.abs(q.t[1]) < 0.05) { ls = q.s; for (const s of [-1, 1]) legs.push(mad(q.p, q.r, s * (q.w / 2 - 0.03))); }
  const lm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.013, 0.013, 1, 10), MT.blue, legs.length), M = new THREE.Matrix4(); legs.forEach((p, i) => { const h = p[1] - 0.04 - fy; M.makeScale(1, h, 1).setPosition(p[0], fy + h / 2, p[2]); lm.setMatrixAt(i, M); }); lm.castShadow = true; lm.frustumCulled = false; world.add(lm);
  /* obstacles */
  for (const o of c.things) {
    if (o.base && o.move) { const g = frameOf([0, 0, 0], o.R), m = mesh(box(o.half[0] * 2, 0.04, o.half[2] * 2), MT.stripe); for (const s of [-1, 1]) m.add(mesh(box(o.half[0] * 2, 0.024, 0.014), MT.ink, 0, 0.032, s * (o.half[2] + 0.007))); g.add(m); world.add(g); movers.push(() => { g.matrix.setPosition(o.pos[0], o.pos[1], o.pos[2]); g.matrixWorldNeedsUpdate = true; }); continue; }
    const W = c.w, base = frameOf([0, 0, 0], o.A); let m; const at = (g, p) => { g.matrix.setPosition(p[0], p[1], p[2]); g.matrixWorldNeedsUpdate = true; };
    if (o.kind === 'bump') { const h = Math.acos((o.r - 0.009) / o.r), g = new THREE.CylinderGeometry(o.r, o.r, o.hz * 2, 10, 1, true, -h, 2 * h); g.rotateZ(Math.PI / 2).rotateY(Math.PI / 2); g.computeBoundingBox(); const b = g.boundingBox; if (Math.abs(b.max.y - o.r) > 1e-3) g.rotateZ(Math.PI / 2 * (Math.abs(b.max.x - o.r) < 1e-3 ? 1 : -1)); m = mesh(g, new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5, side: THREE.DoubleSide })); base.add(m); at(base, o.pos); }
    if (o.kind === 'block') { base.add(mesh(box(o.half[0] * 2, o.half[1] * 2, o.half[2] * 2), MT.stripe)); at(base, o.pos); }
    const gantry = (h, w, back = 0) => { for (const s of [-1, 1]) base.add(mesh(box(0.028, h + 0.06, 0.028), MT.ink, back, h / 2 - 0.03, s * w)); base.add(mesh(box(0.036, 0.036, w * 2 + 0.05), MT.ink, back, h, 0)); };
    if (o.kind === 'hammer') { at(base, mad(o.top, o.A.n, -0.57)); gantry(0.57, W / 2 + 0.17); const arm = new THREE.Group(); arm.position.y = 0.57; arm.add(mesh(rod(0.008, 0.46), MT.steel, 0, -0.23), mesh(new THREE.SphereGeometry(o.r, 28, 20), MT.red, 0, -0.5)); base.add(arm); movers.push(() => { const d = mad(o.pos, o.top, -1); arm.rotation.x = -Math.atan2(dot(d, o.A.r), -dot(d, o.A.n)); }); }
    if (o.kind === 'press') { at(base, o.base); gantry(0.52, W / 2 + 0.05, 0); const lamp = mesh(new THREE.SphereGeometry(0.024, 16, 12), std({ color: '#3a3c44', emissive: '#ff2015', emissiveIntensity: 0 }), -0.03, 0.56, 0), pl = new THREE.Group(); pl.add(mesh(box(o.half[0] * 2, 0.05, o.half[2] * 2), MT.steel, 0, 0.005), mesh(box(o.half[0] * 2 + 0.004, 0.012, o.half[2] * 2 + 0.004), MT.stripe, 0, -0.024), mesh(rod(0.03, 0.4), MT.steel, 0, 0.22)); base.add(pl, lamp, mesh(box(0.1, 0.12, 0.12), MT.ink, 0, 0.56, 0)); lamp.position.x = -0.06; const mark = mesh(box(o.half[0] * 2, 0.001, W - 0.02), std({ color: '#ffb3ad', roughness: 0.8 }), 0, 0.0006, 0); mark.castShadow = false; base.add(mark); movers.push(() => { pl.position.y = dot(mad(o.pos, o.base, -1), o.A.n); lamp.material.emissiveIntensity = o.warn ? 3 : 0; }); }
    if (o.kind === 'arm') { const g = new THREE.Group(); world.add(g); const L = o.hz * 2, a = mesh(rod(o.r, L).rotateZ(Math.PI / 2), MT.stripe, L / 2, 0, 0); g.add(a, mesh(rod(0.03, 0.11), MT.ink, 0, -0.02, 0)); g.position.set(...o.piv); movers.push(() => { g.rotation.y = Math.atan2(-o.u[2], o.u[0]); }); }
    if (o.kind === 'roller') { const b = mesh(new THREE.SphereGeometry(o.r, 32, 24), MT.steel); world.add(b); at(base, mad(o.home, o.A.n, -0.057)); for (const s of [-1, 1]) base.add(mesh(box(0.16, 0.03, 0.22), MT.blue, 0, -0.012, s * (W / 2 + 0.125)), mesh(box(0.16, 0.07, 0.014), MT.ink, 0, 0.03, s * (W / 2 + 0.24))); movers.push(() => { b.position.set(...o.pos); b.quaternion.setFromAxisAngle(V3(o.A.t), o.roll); }); }
    world.add(base);
  }
  /* gates */
  const gate = (q, m, big) => { const g = frameOf(q.p, q), w = q.w / 2 + 0.035, h = big ? 0.42 : 0.34; for (const s of [-1, 1]) g.add(mesh(box(0.02, h + 0.05, 0.02), MT.ink, 0, h / 2 - 0.025, s * w)); const b = mesh(box(0.012, 0.07, w * 2), m.clone(), 0, h - 0.02, 0); g.add(b); world.add(g); return b; };
  c.checks.forEach(i => gates.push(gate(c.path[i], MT.white))); const F = c.path[c.end - 4], fl = gate(F, MT.check, true); fl.material.map = checker.clone(); fl.material.map.repeat.set(8, 1); fl.material.map.needsUpdate = true;
  { const g = frameOf(mad(F.p, F.n, 0.001), F), m = new THREE.Mesh(new THREE.PlaneGeometry(F.w, 0.12).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), MT.check.clone()); m.material.map = checker.clone(); m.material.map.repeat.set(8, 2); m.material.map.needsUpdate = true; m.receiveShadow = true; g.add(m); world.add(g); }
  /* large toys on the floor */
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, cols = [MT.blue, MT.red, MT.white, MT.amber, MT.ink]; let made = 0;
  for (let k = 0; k < 400 && made < 44; k++) { const q = c.path[rnd() * c.path.length | 0], a = rnd() * 6.283, d = 0.8 + rnd() * 2, x = q.p[0] + Math.cos(a) * d, z = q.p[2] + Math.sin(a) * d; if (c.path.some(p => Math.hypot(p.p[0] - x, p.p[2] - z) < 0.72)) continue; made++; const t = rnd(), s = 0.16 + rnd() * 0.24, m = cols[rnd() * 5 | 0]; let o;
    if (t < 0.45) { o = mesh(box(s, s, s), m, x, fy + s / 2, z); if (rnd() < 0.4) o.add(mesh(box(s * 0.7, s * 0.7, s * 0.7), cols[rnd() * 5 | 0], 0, s * 0.85, 0)); } else if (t < 0.6) { o = mesh(new THREE.SphereGeometry(s * 0.6, 32, 20), m, x, fy + s * 0.6, z); } else if (t < 0.8) { o = mesh(new THREE.CylinderGeometry(0, s * 0.45, s * 1.5, 28), MT.amber, x, fy + s * 0.75, z); o.add(mesh(new THREE.CylinderGeometry(s * 0.17, s * 0.27, s * 0.32, 28), MT.white, 0, -s * 0.07, 0), mesh(box(s, 0.02, s), MT.amber, 0, -s * 0.74, 0)); }
    else { o = new THREE.Group(); const L = 0.9; o.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, L, 6).rotateZ(Math.PI / 2), m), mesh(new THREE.CylinderGeometry(0, 0.035, 0.1, 6).rotateZ(-Math.PI / 2), MT.white, L / 2 + 0.05, 0, 0), mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 12).rotateZ(Math.PI / 2), MT.steel, -L / 2, 0, 0)); o.position.set(x, fy + 0.032, z); } o.rotation.y = rnd() * 6.28; world.add(o); }
  scene.add(world);
}

/* ---------- Sound ---------- */
let AC = null, eng = null; const snd = {
  start() { if (!saved.sound) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); if (!eng) { const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(AC.destination); o.start(); o2.start(); eng = { o, o2, f, g }; } } catch { AC = null; } },
  engine(v, gas, on) { if (!eng) return; const t = AC.currentTime, k = Math.abs(v), q = 48 + k * 38 + gas * 14; eng.o.frequency.setTargetAtTime(q, t, 0.06); eng.o2.frequency.setTargetAtTime(q * 0.502, t, 0.06); eng.f.frequency.setTargetAtTime(260 + k * 170 + gas * 260, t, 0.06); eng.g.gain.setTargetAtTime(on && saved.sound ? 0.025 + gas * 0.03 : 0, t, 0.08); },
  hit(p) { if (!AC || !saved.sound) return; const n = AC.sampleRate * 0.16 | 0, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 7); const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 700; f.Q.value = 0.8; g.gain.value = Math.min(0.7, p); s.connect(f); f.connect(g); g.connect(AC.destination); s.start(); },
  tone(list) { if (!AC || !saved.sound) return; list.forEach((h, i) => { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * 0.09; o.type = 'triangle'; o.frequency.value = h; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.24); }); },
};

/* ---------- Game flow ---------- */
let g = null, mode = 'menu', slow = 0, shake = 0, hintT = 0, hintText = '', lastD = 0, loops = new Map(), hitT = 0, ending = 0;
function load(demo) {
  g = new Game(saved.course, saved.car, { wasm, car, help: !demo && saved.help }); buildWorld(g.course, g.floor); skin.setPaint(saved.paint); skin.paint(); loops = new Map();
  for (const q of g.course.path) if (q.zone.name === 'loop') { const e = loops.get(q.zone) || { n: 0, c: [0, 0, 0], q }; e.c = mad(e.c, q.p, 1); e.n++; loops.set(q.zone, e); }
  lastD = 0; slow = shake = 0; ending = 0; hint(''); if (demo) g.start(); camInit = false; hud();
}
function menu() { mode = 'menu'; load(true); show('menu'); draw(); }
function drive() { snd.start(); mode = 'drive'; load(false); g.start(); show('hud'); keys.clear(); hint(phone || touched ? 'Hold Gas. Move your left thumb to steer.' : 'Hold the up arrow. Steer with left and right.', 3); }
function show(id) { for (const k of ['menu', 'hud', 'pause', 'end']) $(k).hidden = k !== id && !(k === 'hud' && id === 'pause'); }
function pause(on) { if (mode === 'drive' && on) { mode = 'pause'; show('pause'); $('p-go').focus({ preventScroll: true }); } else if (mode === 'pause' && !on) { mode = 'drive'; keys.clear(); show('hud'); } }
function hint(t, sec = 1.6, bad) { hintText = t; hintT = sec; $('hint').textContent = t; $('hint').hidden = !t; $('hint').className = bad ? 'bad' : ''; }
const secs = () => g.time / PACE;
function finish() {
  const won = g.state === 'done', st = g.stars(), b = saved.best[saved.course]; if (won && (!b || st > b.stars || (st === b.stars && g.damage < b.damage))) { saved.best[saved.course] = { stars: st, damage: g.damage, time: secs() }; store.set(saved); }
  mode = 'end'; show('end'); $('e-title').textContent = won ? (g.damage < 1 ? 'No damage' : ['', 'You finished', 'Good drive', 'Excellent drive'][st]) : 'The car is broken'; $('e-stars').innerHTML = star(st); const lost = [...g.lost].map(i => Lab.PARTS[i].name.toLowerCase());
  $('e-text').textContent = won ? (st < 3 ? `Keep the damage less than ${st === 2 ? 20 : 50}% to get ${st + 1} stars.` : 'You got all the stars on this course.') + (lost.length ? ` Lost: ${lost.join(', ')}.` : '') : g.why || ''; $('e-dmg').textContent = Math.round(g.damage) + '%'; $('e-time').textContent = secs().toFixed(1) + ' s'; $('e-falls').textContent = g.falls;
  const i = COURSES.findIndex(c => c.id === saved.course), n = COURSES[i + 1]; $('e-next').textContent = won && n ? 'Next: ' + n.name : 'Drive again'; $('e-again').hidden = !(won && n); $('e-next').onclick = () => { if (won && n) { saved.course = n.id; store.set(saved); } drive(); }; $('e-next').focus({ preventScroll: true });
}
const star = n => [0, 1, 2].map(i => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}" aria-hidden="true"><path d="m12 2.500 2.900 6.200 6.700.8-5 4.600 1.400 6.700-6-3.400-6 3.400 1.400-6.700-5-4.600 6.700-.8z"/></svg>`).join('') + `<span style="position:absolute;clip-path:inset(50%)">${n} of 3 stars</span>`;
function hud() { const d = Math.round(g.damage); $('dmg').querySelector('b').textContent = d + '%'; $('meter').firstElementChild.style.width = d + '%'; $('clock').textContent = secs().toFixed(1) + ' s'; $('prog').firstElementChild.style.width = g.idx / g.course.end * 100 + '%'; gates.forEach((b, i) => { if (g.last >= g.course.checks[i] && !b.done) { b.done = 1; b.material.color.set(BLUE); } }); }
function events() {
  for (const e of g.events.splice(0)) { if (mode !== 'drive') { if (e.type === 'finish' || e.type === 'over') load(true); continue; }
    if (e.type === 'check') { hint('Checkpoint'); snd.tone([660, 880]); } if (e.type === 'lost') { hint(e.name + ' came off', 2, true); slow = 0.7; } if (e.type === 'back') { hint(e.fell ? 'The car fell: +4% damage' : 'Back to the checkpoint', 1.8, e.fell); camInit = false; } if (e.type === 'finish') { snd.tone([523, 659, 784, 1047]); ending = 1; } if (e.type === 'over') { g.why = e.why; hint(e.why, 3, true); ending = 1.6; } }
  if (mode !== 'drive') return; const jump = g.damage - lastD; lastD = g.damage; if (jump > 5) slow = Math.max(slow, 0.5);
  const p = Math.max((g.shock - 14) / 90, g.bang / 500, g.scrape / 260); hitT -= 1; if (p > 0.06 && hitT <= 0) { snd.hit(p); shake = Math.min(0.03, p * 0.03); hitT = 6; if (p > 0.25 && navigator.vibrate) try { navigator.vibrate(25); } catch { /* not available */ } }
  if (!hintText && g.state === 'run') { if ((g.wrong || 0) > 0.8) hint(phone || touched ? 'Wrong way: use the arrow button at the top' : 'Wrong way: press R to put the car back', 1.2, true); else { const s = g.course.path[g.idx].s; for (const q of g.course.signs) { const d = g.course.path[q.i].s - s; if (!q.seen && d < 0.5 && d > -0.6) { q.seen = 1; hint(q.text, 2); } } } }
}

/* ---------- Controls ---------- */
const keys = new Set(), T = { steer: 0, gas: 0, brake: 0 }; let touched = false;
const MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'g', KeyW: 'g', ArrowDown: 'b', KeyS: 'b', Space: 'b' };
addEventListener('keydown', e => { const k = MAP[e.code]; if (mode === 'drive' && k) { keys.add(k); e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyR' && mode === 'drive') g.back(false); if (e.code === 'KeyP' || e.code === 'Escape') mode === 'drive' ? pause(true) : mode === 'pause' && pause(false); if (e.code === 'Enter' && mode === 'menu' && !e.target.closest('button')) drive(); });
addEventListener('keyup', e => { const k = MAP[e.code]; if (k && ![...held].some(c => c !== e.code && MAP[c] === k)) keys.delete(k); }); const held = new Set(); addEventListener('keydown', e => held.add(e.code), true); addEventListener('keyup', e => held.delete(e.code), true);
addEventListener('blur', () => { keys.clear(); held.clear(); pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); if (AC) AC.suspend(); } else if (AC) AC.resume(); });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touched) { touched = true; $('touch').hidden = false; } }, true); $('touch').hidden = !phone; addEventListener('contextmenu', e => e.preventDefault()); addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.sheet')) e.preventDefault(); }, { passive: false });
{ /* steering: put the thumb on the left side and move it */
  const z = $('steer'), knob = $('knob'), set = v => { T.steer = v; knob.style.transform = `translateX(${v * 56}px)`; }; let id = null, x0 = 0;
  z.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; z.setPointerCapture(id); const r = $('track').getBoundingClientRect(), c = r.left + r.width / 2; x0 = Math.abs(e.clientX - c) < r.width / 2 ? c : e.clientX; set(Math.max(-1, Math.min(1, (e.clientX - x0) / 56))); });
  z.addEventListener('pointermove', e => { if (e.pointerId === id) set(Math.max(-1, Math.min(1, (e.clientX - x0) / 56))); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, e => { if (e.pointerId === id) { id = null; set(0); } });
  for (const k of ['gas', 'brake']) { const b = $(k); let p = null; b.addEventListener('pointerdown', e => { p = e.pointerId; b.setPointerCapture(p); T[k] = 1; b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => { if (e.pointerId === p) { p = null; T[k] = 0; b.classList.remove('on'); } }); }
}
function input() { const s = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), a = T.steer; g.input.steer = s || Math.sign(a) * Math.pow(Math.abs(a), 1.4); g.input.gas = keys.has('g') || T.gas ? 1 : 0; g.input.brake = keys.has('b') || T.brake ? 1 : 0; }

/* ---------- Loop ---------- */
let last = performance.now(), size = '', camInit = false, side = 0, avg = 16, slowFrames = 0; const cp = new THREE.Vector3(), ct = new THREE.Vector3(), dir = new THREE.Vector3(1, 0, 0), want = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
function camera(dt) {
  const q = g.course.path[g.idx], c = V3(g.com), F = g.F.X, kd = camInit ? 1 - Math.exp(-dt * 5) : 1, port = cam.aspect < 1; let zone = q.zone.name === 'loop' ? q.zone : null; if (!zone && loops.size) { const a = g.course.path[Math.min(g.course.end, g.idx + 6)]; if (a.zone.name === 'loop') zone = a.zone; }
  tmp.set(q.t[0] * 1.2 + F[0], 0, q.t[2] * 1.2 + F[2]); if (zone || tmp.lengthSq() < 0.05) tmp.copy(dir); tmp.normalize(); dir.lerp(tmp, kd).normalize();
  const back = port ? 0.74 : 0.62, up = port ? 0.42 : 0.3; want.copy(c).addScaledVector(dir, -back); want.y = c.y + up; look.copy(c).addScaledVector(dir, 0.22); look.y += 0.03; side += ((zone ? 1 : 0) - side) * (camInit ? 1 - Math.exp(-dt * 4) : 1);
  if (zone) { const e = loops.get(zone), m = mad([0, 0, 0], e.c, 1 / e.n), R = mad(m, e.q.r, -(port ? 2.1 : 1.3), e.q.t, -(port ? 0.9 : 0.8)); loopP.set(R[0], m[1] + 0.12, R[2]); loopL.set((m[0] + c.x) / 2, (m[1] + c.y) / 2, (m[2] + c.z) / 2); } if (side > 0.01) { want.lerp(loopP, side); look.lerp(loopL, side); }
  if (mode === 'menu' && innerWidth > 640) { want.addScaledVector(dir, -0.25); want.y += 0.08; }
  const k = camInit ? 1 - Math.exp(-dt * (side > 0.3 ? 7 : 11)) : 1; cp.lerp(want, k); ct.lerp(look, camInit ? 1 - Math.exp(-dt * 16) : 1); camInit = true; if (shake > 0.0005) { cp.x += (Math.random() - 0.5) * shake; cp.y += (Math.random() - 0.5) * shake; shake *= 0.86; }
  cam.position.copy(cp); cam.lookAt(ct); sun.target.position.copy(c); sun.position.set(c.x - 0.9, c.y + 2.6, c.z + 1.1);
}
const loopP = new THREE.Vector3(), loopL = new THREE.Vector3();
function resize() { const w = innerWidth, h = innerHeight, k = w + ',' + h + ',' + ratio + mode; if (k === size) return; size = k; ren.setPixelRatio(ratio); ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 64 : 50; /* keep the car clear of the menu */
  if (mode === 'menu') { const wide = !(w <= 640 && h > w), mw = wide ? $('menu').offsetWidth : 0, mh = wide ? 0 : $('menu').offsetHeight; cam.setViewOffset(w, h, -mw / 2, mh / 2, w, h); } else if (mode === 'end' && w >= 900) cam.setViewOffset(w, h, $('end').offsetWidth / 2, 0, w, h); else if (mode === 'end' && w <= 640 && h > w) cam.setViewOffset(w, h, 0, $('end').offsetHeight / 2, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
function loop(now) {
  requestAnimationFrame(loop); const raw = now - last; last = now; const dt = Math.min(0.045, Math.max(0.004, raw / 1000)); resize();
  if (mode === 'menu' || mode === 'drive' || mode === 'end') {
    if (mode === 'drive') input(); else if (mode === 'menu') g.pilot(true); const t0 = performance.now(); slow = Math.max(0, slow - dt); hintT -= dt; if (hintText && hintT <= 0) hint('');
    g.advance(dt * PACE * (slow > 0 ? 0.3 : 1), () => performance.now() - t0 > (phone ? 15 : 18)); events(); if (mode === 'drive' && ending > 0) { ending -= dt; if (ending <= 0) finish(); } if (mode === 'drive') hud();
    skin.update(g.sim.x); movers.forEach(f => f()); blobShadow(); camera(dt); snd.engine(g.speed, g.input.gas, mode === 'drive');
    avg += (Math.min(100, raw) - avg) * 0.04; if (mode === 'drive' && avg > 27 && ++slowFrames > 90) { slowFrames = 0; avg = 20; if (ratio > 1) ratio = Math.max(1, ratio - 0.4); else if (ren.shadowMap.enabled) { ren.shadowMap.enabled = false; sun.castShadow = false; } }
  } else snd.engine(0, 0, false);
  ren.render(scene, cam);
}

/* ---------- Menu ---------- */
function draw() {
  $('courses').innerHTML = COURSES.map(c => { const b = saved.best[c.id]; return `<button data-id="${c.id}" aria-pressed="${c.id === saved.course}"><b>${c.name}</b><span class="stars" style="grid-column:auto">${star(b ? b.stars : 0)}</span><span>${c.say}</span></button>`; }).join('');
  $('cars').innerHTML = Object.entries(CARS).map(([k, c]) => `<button data-id="${k}" aria-pressed="${k === saved.car}">${c.name}</button>`).join(''); $('carsay').textContent = CARS[saved.car].say;
  $('paints').innerHTML = [[BLUE, 'Blue'], [RED, 'Red'], ['#0c8a5f', 'Green'], ['#f2f1ec', 'White'], ['#2b2d34', 'Black']].map(p => `<button data-id="${p[0]}" style="--c:${p[0]}" aria-label="${p[1]}" aria-pressed="${p[0] === saved.paint}"></button>`).join(''); $('p-help').textContent = 'Steering help: ' + (saved.help ? 'on' : 'off'); $('p-sound').textContent = 'Sound: ' + (saved.sound ? 'on' : 'off');
}
const pick = (id, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { fn(b.dataset.id); store.set(saved); draw(); } });
pick('courses', v => { if (v !== saved.course) { saved.course = v; load(true); } }); pick('cars', v => { if (v !== saved.car) { saved.car = v; load(true); } }); pick('paints', v => { saved.paint = v; skin.setPaint(v); skin.paint(); });
$('go').onclick = drive; $('b-back').onclick = () => g.back(false); $('b-pause').onclick = () => pause(true); $('p-go').onclick = () => pause(false); $('p-again').onclick = $('e-again').onclick = drive; $('p-menu').onclick = $('e-menu').onclick = menu; $('p-sound').onclick = () => { saved.sound = !saved.sound; store.set(saved); if (saved.sound) snd.start(); draw(); };
$('p-help').onclick = () => { saved.help = g.help = !saved.help; store.set(saved); draw(); };
menu(); requestAnimationFrame(loop); window.stuntState = { get g() { return g; }, get mode() { return mode; }, get avg() { return avg; }, get ratio() { return ratio; }, cam };
}
