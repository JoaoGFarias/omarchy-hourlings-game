// The 3D world: an area built from its map, people and creatures as paper figures that stand in it, and the small
// stage where matches are held. Only drawing; what happens is decided in tale.js and battle.js.
const DARK = PALETTE.mode === 'dark', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), STAGE = new THREE.Vector3(0, 0, 400);
// The world has colours of its own, for its hour. The theme only leans on them a little.
const toned = (hex, k = 0.1) => blend(hex, PALETTE.background, k);
let _land = null, _dome = null, _sunDisc = null, _mists = [], _turning = [], _ripples = null;
const _noise = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const _plain = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true, ...more });
const _soft = (size, stops) => { const c = document.createElement('canvas').getContext('2d'), h = size / 2; c.canvas.width = c.canvas.height = size; const g = c.createRadialGradient(h, h, h * 0.08, h, h, h); for (const [at, color] of stops) g.addColorStop(at, color); c.fillStyle = g; c.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c.canvas); };

function buildSky() {
  scene.add(new THREE.AmbientLight('#fff2f4', DARK ? 1.35 : 0.8));      // the valley is bright in every theme
  const ball = new THREE.SphereGeometry(120, 24, 24); ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3), 3));
  _dome = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); _dome.renderOrder = -2; _dome.frustumCulled = false; scene.add(_dome);
  _sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: _soft(256, [[0, 'rgba(255,250,225,1)'], [0.27, 'rgba(255,240,200,1)'], [0.31, 'rgba(255,222,170,.5)'], [1, 'rgba(255,210,150,0)']]), transparent: true, fog: false, depthWrite: false })); _sunDisc.renderOrder = -1; scene.add(_sunDisc);
  camera.far = 260; camera.updateProjectionMatrix();
}
function paintSky(colors, high) {
  const stops = (colors.length === 2 ? [colors[0], blend(colors[0], colors[1], 0.6), colors[1]] : colors).map(hex => new THREE.Color(toned(hex))), { position, color } = _dome.geometry.attributes, tone = new THREE.Color();
  for (let i = 0; i < position.count; i++) { const k = clamp(position.getY(i) / 120 * 2.6 + 0.04, 0, 1) * 2, low = k < 1; tone.copy(low ? stops[2] : stops[1]).lerp(low ? stops[1] : stops[0], low ? k : k - 1).toArray(color.array, i * 3); }
  color.needsUpdate = true; scene.fog.color.copy(stops[2]).lerp(stops[1], 0.35); scene.fog.near = 20; scene.fog.far = 74; scene.background.copy(scene.fog.color);
  _sunDisc.userData.high = high; sun.color.set('#fff1dc').lerp(stops[2], 0.4);
}

// Many small things of one shape and one material, each with its own place and colour.
function scatter(group, geometry, material, all, shadow = false) {
  if (!all.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, all.length), m = new THREE.Object3D(), color = new THREE.Color();
  all.forEach(({ x, y = 0, z, s = 1, sy = s, turn = 0, tilt = 0, tint }, i) => { m.position.set(x, y, z); m.rotation.set(tilt, turn, 0); m.scale.set(s, sy, s); m.updateMatrix(); mesh.setMatrixAt(i, m.matrix); mesh.setColorAt(i, color.set(tint)); });
  mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
}
const solid = (group, geometry, color, [x, y, z], turn = 0) => { const mesh = new THREE.Mesh(geometry, color.isMaterial ? color : _plain(color)); mesh.position.set(x, y, z); mesh.rotation.y = turn; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
const _scrapAll = group => { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); o.dispose?.(); }); };
const COLOURS = { grass: '#7fc48a', path: '#e6c79a', water: '#7ccfd8', leaf: '#4fa888', flower: '#ff9fb2', hill: '#8f9fd0', crop: '#8fc062' }, WHITE = '#ffffff';
const _hues = now => Object.fromEntries(Object.entries({ ...COLOURS, ...now.ground }).map(([k, v]) => [k, toned(v, 0.07)]));

function buildLand(content, g) {
  if (_land) _scrapAll(_land);
  const area = content.areas.get(g.area), now = mood(content, g), hue = _hues(now), wide = area.map[0].length, high = area.map.length, land = _land = new THREE.Group(), EDGE = 9; _mists = []; _turning = [];
  const kind = (x, y) => { const t = area.legend[area.map[y]?.[x]] ?? 'hill'; return t.includes(':') ? 'grass' : t; }, bright = now.mist < 0.4;
  paintSky(now.sky, bright ? 1 : 0);
  // The ground: a corner between tiles takes a little from each, so nothing looks square.
  const bare = { path: hue.path, bridge: hue.water, water: blend(hue.water, hue.grass, 0.25), reeds: blend(hue.grass, hue.water, 0.35), hill: blend(hue.hill, hue.grass, 0.14), barley: blend(hue.crop, hue.path, 0.45), house: hue.path, mill: hue.path, clock: hue.path, sand: hue.path, camp: hue.path };
  const tileColor = (x, y) => new THREE.Color(bare[kind(x, y)] ?? hue.grass), near = high - 1;
  const lift = (x, y) => { const t = kind(x, y); if (t === 'water' || t === 'bridge') return -0.42; if (t !== 'hill') return 0; const out = Math.max(0, -x, -y, x - wide + 1, y - near), k = y >= near ? 0.12 : 0.32; return (y >= near ? 0.3 : 0.9) + _noise(x, y) * (y >= near ? 0.4 : 0.9) + out * k + _noise(x * 3, y) * out * k * 0.8; };
  const heights = new Map(), hueAt = new Map(), spots_ = [], tints = [];
  for (let y = -EDGE; y <= high + EDGE; y++) for (let x = -EDGE; x <= wide + EDGE; x++) {
    const four = [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]], l = four.map(([i, j]) => lift(i, j)), sum = new THREE.Color(0, 0, 0); for (const [i, j] of four) sum.add(tileColor(i, j));
    heights.set(`${x},${y}`, Math.min(...l) < 0 ? (l.every(v => v < 0) ? -0.5 : -0.16) : l.includes(0) ? 0 : (l[0] + l[1] + l[2] + l[3]) / 4); hueAt.set(`${x},${y}`, sum.multiplyScalar(0.25));
  }
  for (let y = -EDGE; y < high + EDGE; y++) for (let x = -EDGE; x < wide + EDGE; x++) {
    const mine = tileColor(x, y), light_ = 0.94 + _noise(x * 7, y * 5) * 0.11, q = [[x, y], [x, y + 1], [x + 1, y + 1], [x + 1, y]].map(([i, j]) => [i - 0.5, heights.get(`${i},${j}`), j - 0.5, hueAt.get(`${i},${j}`).clone().lerp(mine, 0.45).multiplyScalar(light_)]);
    for (const i of (x + y) & 1 ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3]) { spots_.push(q[i][0], q[i][1], q[i][2]); tints.push(q[i][3].r, q[i][3].g, q[i][3].b); }
  }
  const earth = new THREE.BufferGeometry(); earth.setAttribute('position', new THREE.Float32BufferAttribute(spots_, 3)); earth.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3)); earth.computeVertexNormals();
  const floor = new THREE.Mesh(earth, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })); floor.receiveShadow = true; land.add(floor);
  // Water, with light moving on it.
  const w = document.createElement('canvas').getContext('2d'); w.canvas.width = w.canvas.height = 256; w.fillStyle = hue.water; w.fillRect(0, 0, 256, 256); w.strokeStyle = blend(hue.water, WHITE, 0.55); w.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const x = _noise(i, 1) * 256, y = _noise(i, 2) * 256, l = 12 + _noise(i, 3) * 26; w.lineWidth = 2 + _noise(i, 4) * 2; for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) { w.beginPath(); w.moveTo(x + dx, y + dy); w.quadraticCurveTo(x + dx + l / 2, y + dy - 6, x + dx + l, y + dy); w.stroke(); } }
  _ripples = new THREE.CanvasTexture(w.canvas); _ripples.colorSpace = THREE.SRGBColorSpace; _ripples.wrapS = _ripples.wrapT = THREE.RepeatWrapping; _ripples.repeat.set(wide / 5, high / 5);
  const pond = new THREE.Mesh(new THREE.PlaneGeometry(wide, high + 2), new THREE.MeshStandardMaterial({ map: _ripples, roughness: 0.35, transparent: true, opacity: 0.9 })); pond.rotation.x = -Math.PI / 2; pond.position.set(wide / 2 - 0.5, -0.13, high / 2 + 0.5); pond.receiveShadow = true; land.add(pond);

  const trunks = [], crowns = [], blades = [], stems = [], blooms = [], reeds = [], tips = [], rocks = [], posts = [], rails = [], corn = [], planks = [];
  for (let y = -EDGE; y < high + EDGE; y++) for (let x = -EDGE; x < wide + EDGE; x++) {
    const t = kind(x, y), r = n => _noise(x * 13 + n, y * 17 + n * 3), spot = n => ({ x: x + (r(n) - 0.5) * 0.9, z: y + (r(n + 0.5) - 0.5) * 0.9 }), outside = x < 0 || y < 0 || x >= wide || y >= high;
    if (t === 'trees' || (t === 'hill' && r(9) > (outside ? 0.72 : 0.5) && y < near)) tree(trunks, crowns, spot(2), t === 'hill' ? lift(x, y) * 0.82 : 0, 0.66 + r(1) * 0.36, blend(t === 'hill' ? blend(hue.leaf, hue.hill, 0.45) : hue.leaf, r(3) > 0.5 ? hue.grass : hue.hill, r(4) * 0.4), r);
    if (outside) continue;
    if (t === 'grass' || t === 'flowers' || t === 'reeds') for (let n = 0; n < 3; n++) if (r(20 + n) > 0.35) blades.push({ ...spot(30 + n), y: 0.1, s: 0.7 + r(n) * 0.7, turn: r(n) * 6, tint: blend(hue.grass, r(n + 40) > 0.5 ? hue.leaf : WHITE, 0.24) });
    if (t === 'flowers' || (t === 'grass' && r(50) > 0.82)) for (let n = 0; n < (t === 'flowers' ? 8 : 2); n++) { const at = spot(60 + n), h = 0.2 + r(70 + n) * 0.2; stems.push({ ...at, y: h / 2, s: 1, sy: h, tint: hue.leaf }); blooms.push({ ...at, y: h, s: 0.8 + r(80 + n) * 0.5, turn: r(n) * 6, tint: [hue.flower, WHITE, '#ffe08a', blend(hue.flower, '#8a6bff', 0.55)][Math.floor(r(90 + n) * 4)] }); }
    if (t === 'reeds') for (let n = 0; n < 7; n++) { const at = spot(100 + n), h = 0.6 + r(110 + n) * 0.6; reeds.push({ ...at, y: h / 2, sy: h, tint: blend(hue.leaf, hue.path, r(n) * 0.5) }); if (r(120 + n) > 0.5) tips.push({ ...at, y: h, tint: '#8a5a3c' }); }
    if (t === 'rock' || (t === 'water' && r(8) > 0.93)) rocks.push({ ...spot(3), y: t === 'rock' ? 0.22 : -0.1, s: t === 'rock' ? 0.55 + r(4) * 0.3 : 0.24, turn: r(5) * 6, tint: '#a9a6bd' });
    if (t === 'fence') { posts.push({ x, z: y, y: 0.32, tint: '#c79a6a' }); for (const h of [0.26, 0.5]) { if (kind(x + 1, y) === 'fence') rails.push({ x: x + 0.5, z: y, y: h, tint: '#dcb384' }); if (kind(x, y + 1) === 'fence') rails.push({ x, z: y + 0.5, y: h, turn: Math.PI / 2, tint: '#dcb384' }); } }
    if (t === 'barley') for (let n = 0; n < 16; n++) { const h = 0.5 + r(130 + n) * 0.35; corn.push({ x: x - 0.4 + (n % 4) * 0.27 + r(n) * 0.08, z: y - 0.4 + Math.floor(n / 4) * 0.27, y: h / 2, s: 1, sy: h, tilt: (r(140 + n) - 0.5) * 0.3, tint: blend(hue.crop, r(150 + n) > 0.5 ? WHITE : hue.path, 0.28) }); }
    if (t === 'bridge') for (let n = 0; n < 4; n++) planks.push({ x, z: y - 0.375 + n * 0.25, y: 0, tint: blend('#c99a6c', WHITE, r(n) * 0.25) });
    if (t === 'sign') { solid(land, new THREE.CylinderGeometry(0.06, 0.07, 1), '#9a7048', [x, 0.5, y]); solid(land, new THREE.BoxGeometry(1, 0.5, 0.09), '#e3bd88', [x, 0.98, y + 0.05], 0.1); for (const [h, l] of [[1.05, 0.7], [0.92, 0.5]]) solid(land, new THREE.BoxGeometry(l, 0.05, 0.03), '#8a5a3c', [x, h, y + 0.12], 0.1); }
    if (t === 'lamp') { solid(land, new THREE.CylinderGeometry(0.05, 0.08, 1.7), '#5a5470', [x, 0.85, y]); solid(land, new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), [x, 1.8, y]); }
    if (t === 'camp') tent(land, x, y); else if (t === 'house') house(land, x, y); else if (t === 'mill') mill(land, x, y); else if (t === 'clock') tower(land, x, y, bright);
  }
  const one = _plain(WHITE);
  scatter(land, new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6), one, trunks, true); scatter(land, new THREE.IcosahedronGeometry(1, 1), one, crowns, true); scatter(land, new THREE.ConeGeometry(0.07, 0.26, 4), one, blades); scatter(land, new THREE.CylinderGeometry(0.012, 0.016, 1, 4), one, stems); scatter(land, new THREE.DodecahedronGeometry(0.085), one, blooms);
  scatter(land, new THREE.CylinderGeometry(0.018, 0.03, 1, 4), one, reeds); scatter(land, new THREE.CylinderGeometry(0.045, 0.045, 0.24, 6), one, tips); scatter(land, new THREE.DodecahedronGeometry(0.6), one, rocks, true); scatter(land, new THREE.BoxGeometry(0.12, 0.7, 0.12), one, posts, true); scatter(land, new THREE.BoxGeometry(1, 0.07, 0.05), one, rails); scatter(land, new THREE.ConeGeometry(0.055, 1, 4), one, corn); scatter(land, new THREE.BoxGeometry(1.06, 0.08, 0.21), one, planks);
  if (now.mist > 0) {
    const map = _soft(128, [[0, 'rgba(255,255,255,.85)'], [1, 'rgba(255,255,255,0)']]), veil = new THREE.Color(toned(now.sky.at(-1), 0.05)).lerp(new THREE.Color(WHITE), 0.35);
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 2), new THREE.MeshBasicMaterial({ map, color: veil, transparent: true, opacity: now.mist * (0.22 + _noise(i, 5) * 0.2), depthWrite: false })); m.position.set(_noise(i, 6) * wide, 0.45 + _noise(i, 7) * 0.5, _noise(i, 8) * high); m.userData = { x: m.position.x, speed: 0.1 + _noise(i, 9) * 0.2, i }; _mists.push(m); land.add(m); }
  }
  scene.add(land);
}
function tree(trunks, crowns, at, y, s, tone, r) { trunks.push({ ...at, y: y + 0.4 * s, s, tint: '#7a5a4a' }); for (const [dy, k, n] of [[1.05, 0.66, 5], [1.6, 0.5, 6], [2, 0.32, 7]]) crowns.push({ x: at.x + (r(n) - 0.5) * 0.24, z: at.z + (r(n + 1) - 0.5) * 0.24, y: y + dy * s, s: k * s, turn: r(n) * 6, tint: blend(tone, WHITE, dy * 0.1) }); }
function tent(land, x, y) {
  solid(land, new THREE.ConeGeometry(0.95, 1.35, 4), '#f0a868', [x - 0.9, 0.67, y - 0.7], Math.PI / 4); solid(land, new THREE.ConeGeometry(0.3, 0.8, 3), '#7a4a3a', [x - 0.9, 0.4, y - 0.12], Math.PI);
  for (let i = 0; i < 6; i++) solid(land, new THREE.DodecahedronGeometry(0.11), '#a9a6bd', [x + Math.cos(i / 6 * TAU) * 0.3, 0.06, y + Math.sin(i / 6 * TAU) * 0.3]);
  const fire = solid(land, new THREE.ConeGeometry(0.17, 0.5, 6), new THREE.MeshBasicMaterial({ color: '#ffb347' }), [x, 0.3, y]); fire.castShadow = false; _turning.push(t => { const k = calm() ? 1 : 1 + Math.sin(t * 7) * 0.1; fire.scale.set(2 - k, k, 2 - k); });
  solid(land, new THREE.BoxGeometry(1, 0.42, 0.62), '#6f8fd8', [x + 1.15, 0.52, y - 0.75]); solid(land, new THREE.CylinderGeometry(0.36, 0.36, 0.98, 10), '#fff0dc', [x + 1.15, 0.78, y - 0.75]).rotation.z = Math.PI / 2;
  for (const k of [-0.32, 0.32]) solid(land, new THREE.CylinderGeometry(0.25, 0.25, 0.07, 12), '#8a5a3c', [x + 1.15 + k, 0.26, y - 0.4]).rotation.x = Math.PI / 2;
}
function house(land, x, y) {
  const s = new THREE.Shape(); s.moveTo(-1.05, 0); s.lineTo(0, 0.95); s.lineTo(1.05, 0); const top = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }); top.translate(0, 0, -0.8);
  solid(land, new THREE.BoxGeometry(1.7, 1.15, 1.3), '#fff0dc', [x, 0.57, y - 0.3]); solid(land, top, '#d8705a', [x, 1.1, y - 0.3]); solid(land, new THREE.BoxGeometry(0.38, 0.7, 0.06), '#8a5a3c', [x - 0.35, 0.35, y + 0.36]); solid(land, new THREE.BoxGeometry(0.4, 0.34, 0.06), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), [x + 0.36, 0.68, y + 0.36]); solid(land, new THREE.BoxGeometry(0.24, 0.7, 0.24), '#b9785f', [x + 0.55, 1.85, y - 0.5]);
}
function mill(land, x, y) {
  solid(land, new THREE.CylinderGeometry(0.75, 1.05, 2.5, 10), '#fff0dc', [x, 1.25, y - 0.4]); solid(land, new THREE.ConeGeometry(1, 0.95, 10), '#5f7fd0', [x, 2.95, y - 0.4]); solid(land, new THREE.BoxGeometry(0.45, 0.8, 0.1), '#8a5a3c', [x, 0.4, y + 0.6]); solid(land, new THREE.BoxGeometry(0.32, 0.32, 0.06), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), [x, 1.5, y + 0.48]);
  const sails = new THREE.Group(); sails.position.set(x, 2.45, y + 0.62); land.add(sails); for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2 + 0.4; solid(arm, new THREE.BoxGeometry(0.08, 1.6, 0.06), '#8a5a3c', [0, 0.8, 0]); solid(arm, new THREE.BoxGeometry(0.42, 1.1, 0.03), '#ff9f8a', [0.24, 1, 0]); sails.add(arm); }
  _turning.push(t => { if (!calm()) sails.rotation.z = t * 0.22; });
}
function tower(land, x, y, going) {
  solid(land, new THREE.BoxGeometry(0.95, 2.6, 0.95), '#e8d6c4', [x, 1.3, y - 0.2]); solid(land, new THREE.ConeGeometry(0.85, 0.9, 4), '#4f9fa8', [x, 3.05, y - 0.2], Math.PI / 4); solid(land, new THREE.BoxGeometry(1.1, 0.14, 1.1), '#c9a98c', [x, 1.45, y - 0.2]);
  solid(land, new THREE.CylinderGeometry(0.4, 0.4, 0.06, 24), new THREE.MeshBasicMaterial({ color: '#fff6dc' }), [x, 2.05, y + 0.3]).rotation.x = Math.PI / 2;
  const hand = (length, wide, turn) => { const h = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(wide, length, 0.02), new THREE.MeshBasicMaterial({ color: '#3a3350' })); h.position.set(x, 2.05, y + 0.35); h.rotation.z = turn; m.position.y = length / 2; h.add(m); land.add(h); return h; };
  hand(0.2, 0.06, -2.65); const long = hand(0.31, 0.04, 0.3); if (going) _turning.push(t => { long.rotation.z = 0.3 - Math.floor(t) * TAU / 60; });
}

// ---- Paper figures
const _sheet = new THREE.PlaneGeometry(1, 1), _shade = _soft(64, [[0, 'rgba(30,20,60,.5)'], [1, 'rgba(30,20,60,0)']]), _textures = new Map(); _sheet.translate(0, 0.5 - 0.06, 0);
function pictureOf(canvas) { if (!_textures.has(canvas)) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _textures.set(canvas, t); } return _textures.get(canvas); }
// open and shut: the picture with eyes open, and with them closed.
function figure(open_, shut_ = null, size = 1.9, idle = { kind: 'breathe', speed: 1 }) {
  const group = new THREE.Group(), paper_ = new THREE.Mesh(_sheet, new THREE.MeshBasicMaterial({ map: pictureOf(open_), alphaTest: 0.45, side: THREE.DoubleSide })), shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: _shade, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; shadow.scale.setScalar(size * 0.72); group.add(shadow, paper_); scene.add(group);
  return { group, paper: paper_, shadow, size, idle, face: 1, faceNow: 1, phase: Math.random() * 6, blink: 2 + Math.random() * 3, hit: 0, lunge: 0, hop: 0, doze: false, flash: 0, open: open_, shut: shut_ };
}
function drop(f) { scene.remove(f.group); f.paper.material.dispose(); f.shadow.geometry.dispose(); f.shadow.material.dispose(); }
const _paperTone = new THREE.Color('#e9e6ef'), _hitTone = new THREE.Color('#ff9a8a');
function animate(f, t, dt, moving = false) {
  const still = calm(), p = f.phase + t * (f.idle.speed ?? 1), ease = (k, r) => still ? 0 : THREE.MathUtils.damp(k, 0, r, dt); let sy = 1, y = 0, tilt = 0, x = 0;
  f.lunge = ease(f.lunge, 7); f.hit = ease(f.hit, 6); f.hop = Math.max(0, f.hop - dt * 1.6); f.flash = Math.max(0, f.flash - dt * 3);
  if (!still && !f.doze) {
    if (moving) { y = Math.abs(Math.sin(t * 9)) * 0.09; tilt = Math.sin(t * 9) * 0.05; }
    else if (f.idle.kind === 'float') { y = 0.12 + Math.sin(p * 1.8) * 0.08; sy = 1 + Math.sin(p * 3.6) * 0.015; }
    else if (f.idle.kind === 'hop') { const k = Math.max(0, Math.sin(p * 2.4)); y = k * k * 0.1; sy = 1 + (k - 0.4) * 0.05; }
    else if (f.idle.kind === 'sway') { tilt = Math.sin(p * 1.6) * 0.045; sy = 1 + Math.sin(p * 2.2) * 0.012; }
    else if (f.idle.kind === 'shiver') x = Math.sin(p * 30) * 0.008; else sy = 1 + Math.sin(p * 2.2) * 0.025;
    const k = Math.sin(f.hop * Math.PI); y += k * 0.7; sy *= 1 + k * 0.08;
  }
  if (f.doze) { sy = 0.8; tilt = 0.1 * f.face; }
  x += f.lunge * 1.1 * f.face - f.hit * 0.35 * f.face; f.faceNow = still ? f.face : THREE.MathUtils.damp(f.faceNow, f.face, 14, dt);
  const flat = Math.abs(f.faceNow) < 0.08 ? 0.08 * (Math.sign(f.faceNow) || 1) : f.faceNow;
  f.paper.scale.set(f.size * flat / Math.sqrt(sy), f.size * sy, 1); f.paper.position.set(x, y, 0); f.paper.rotation.z = tilt; f.shadow.position.x = x; f.shadow.material.opacity = 1 - Math.min(0.7, y * 0.6);
  f.blink -= dt; const closed = f.doze || f.hit > 0.3 || (f.blink < 0 && !still); if (f.blink < -0.13) f.blink = 2.5 + Math.random() * 4;
  f.paper.material.map = pictureOf(closed && f.shut ? f.shut : f.open); f.paper.material.color.copy(_paperTone).lerp(_hitTone, still ? 0 : f.flash * 0.6);
}

// ---- The small round stage for matches: a dial with six marks, under the same sky.
let _ring = null;
function buildStage(content, g) {
  if (_ring) _scrapAll(_ring);
  const hue = _hues(mood(content, g)), ring = _ring = new THREE.Group(); ring.position.copy(STAGE);
  solid(ring, new THREE.CircleGeometry(60, 40), hue.grass, [0, -0.12, 0]).rotation.x = -Math.PI / 2; solid(ring, new THREE.CylinderGeometry(5.4, 5.7, 0.3, 48), blend(hue.path, WHITE, 0.12), [0, -0.15, 0]); solid(ring, new THREE.TorusGeometry(4.3, 0.04, 6, 60), blend(hue.path, '#7a4a3a', 0.5), [0, 0.01, 0]).rotation.x = Math.PI / 2;
  DIAL.forEach((type, i) => { const a = i / 6 * TAU - TAU / 4; solid(ring, new THREE.CylinderGeometry(0.34, 0.34, 0.06, 18), HOURS[type][0], [Math.cos(a) * 4.85, 0.03, Math.sin(a) * 4.85]).castShadow = false; });
  const trunks = [], crowns = [], blades = [], blooms = [];
  for (let i = 0; i < 110; i++) { const a = _noise(i, 31) * TAU, far = 8.5 + _noise(i, 32) * 24, at = { x: Math.cos(a) * far, z: Math.sin(a) * far }; if (at.z < 2) tree(trunks, crowns, at, 0, 0.9 + _noise(i, 33) * 0.7, blend(hue.leaf, i % 2 ? hue.grass : hue.hill, _noise(i, 34) * 0.5), n => _noise(i, n)); }
  for (let i = 0; i < 300; i++) { const a = _noise(i, 41) * TAU, far = 6 + _noise(i, 42) * 14, at = { x: Math.cos(a) * far, z: Math.sin(a) * far }; if (i % 3) blades.push({ ...at, s: 1 + _noise(i, 43), turn: i, tint: blend(hue.grass, i % 2 ? hue.leaf : WHITE, 0.24) }); else blooms.push({ ...at, y: 0.1, s: 1.2, tint: [hue.flower, WHITE, '#ffe08a'][i / 3 % 3] }); }
  const one = _plain(WHITE); scatter(ring, new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6), one, trunks); scatter(ring, new THREE.IcosahedronGeometry(1, 1), one, crowns); scatter(ring, new THREE.ConeGeometry(0.07, 0.3, 4), one, blades); scatter(ring, new THREE.DodecahedronGeometry(0.085), one, blooms); scene.add(ring);
}

// ---- Small bursts: drops, petals, rays, embers, rings and stars.
const _bits = [], _bitShapes = { drops: new THREE.IcosahedronGeometry(0.09), petals: new THREE.CircleGeometry(0.12, 5), rays: new THREE.PlaneGeometry(0.05, 0.4), embers: new THREE.TetrahedronGeometry(0.1), rings: new THREE.TorusGeometry(0.16, 0.025, 6, 18), stars: new THREE.OctahedronGeometry(0.1) };
function burst(kind, color, at, n = 12) {
  if (calm()) n = Math.ceil(n / 3);
  for (let i = 0; i < n && _bits.length < 80; i++) { const a = i / n * TAU + Math.random(), m = new THREE.Mesh(_bitShapes[kind], new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide })); m.position.copy(at); m.rotation.z = a - Math.PI / 2; scene.add(m); _bits.push({ m, vx: Math.cos(a) * (1 + Math.random()) * 1.5, vy: Math.sin(a) * 1.4 + 1.4, life: 0.7 + Math.random() * 0.3, spin: Math.random() * 6 - 3 }); }
}
function moveBits(dt) { for (let i = _bits.length - 1; i >= 0; i--) { const b = _bits[i]; b.life -= dt; if (b.life <= 0) { scene.remove(b.m); b.m.material.dispose(); _bits.splice(i, 1); continue; } b.vy -= dt * 3; b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.rotation.z += b.spin * dt; b.m.material.opacity = Math.min(1, b.life * 2.5); } }

function moveWorld(t) {
  _dome.position.set(camera.position.x, 0, camera.position.z); _sunDisc.position.set(camera.position.x + 26, 10 + _sunDisc.userData.high * 7, camera.position.z - 100); _sunDisc.lookAt(camera.position);
  for (const act of _turning) act(t);
  if (calm()) return;
  _ripples.offset.set(t * 0.012, Math.sin(t * 0.3) * 0.03);
  for (const m of _mists) m.position.x = m.userData.x + Math.sin(t * m.userData.speed + m.userData.i) * 1.6;
}
