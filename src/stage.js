// The 3D world: an area built from its map, people and creatures as paper figures that stand in it, and the small
// stage where matches are held. Only drawing; what happens is decided in tale.js and battle.js.
const DARK = PALETTE.mode === 'dark';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STAGE = new THREE.Vector3(0, 0, 400);
// The world has colours of its own, for its hour. The theme only leans on them a little.
const toned = (hex, k = 0.1) => blend(hex, PALETTE.background, k);
const AIR = DARK ? 1.35 : 0.8;
const SUN = sun.intensity;
const sunAt = { x: 9, y: 14 }; // the world is bright in every theme
let _air = null;
let _starry = null;
let _land = null;
let _dome = null;
let _sunDisc = null;
let _mists = [];
let _turning = [];
let _ripples = null;
let _clockHands = null; // of the clock tower in this area: { x, y, short, long }
const _noise = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const _plain = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true, ...more });
const _soft = (size, stops) => {
  const c = document.createElement('canvas').getContext('2d');
  const h = size / 2;
  c.canvas.width = c.canvas.height = size;
  const g = c.createRadialGradient(h, h, h * 0.08, h, h, h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c.canvas);
};

function buildSky() {
  _air = new THREE.AmbientLight('#fff2f4', AIR);
  scene.add(_air);
  const ball = new THREE.SphereGeometry(120, 24, 24);
  ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3), 3));
  _dome = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  _dome.renderOrder = -2;
  _dome.frustumCulled = false;
  scene.add(_dome);
  _sunDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshBasicMaterial({
      map: _soft(256, [
        [0, 'rgba(255,250,225,1)'],
        [0.27, 'rgba(255,240,200,1)'],
        [0.31, 'rgba(255,222,170,.5)'],
        [1, 'rgba(255,210,150,0)'],
      ]),
      transparent: true,
      fog: false,
      depthWrite: false,
    }),
  );
  _sunDisc.renderOrder = -1;
  scene.add(_sunDisc);
  const far = new THREE.BufferGeometry();
  const spots = [];
  for (let i = 0; i < 420; i++) {
    const a = _noise(i, 71) * TAU;
    const up = 0.05 + _noise(i, 72) * 0.9;
    const r = Math.sqrt(1 - up * up) * 112;
    spots.push(Math.cos(a) * r, up * 112, Math.sin(a) * r);
  }
  far.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  _starry = new THREE.Points(
    far,
    new THREE.PointsMaterial({
      color: '#fff3d6',
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.85,
      fog: false,
      depthWrite: false,
    }),
  );
  _starry.renderOrder = -1;
  _starry.frustumCulled = false;
  scene.add(_starry);
  camera.far = 260;
  camera.updateProjectionMatrix();
}

// The light of an area: where its sun or moon stands, how strong and what colour it is, and how the air between glows.
function paintSky(colors, light, high) {
  const stops = (colors.length === 2 ? [colors[0], blend(colors[0], colors[1], 0.6), colors[1]] : colors).map(
    hex => new THREE.Color(toned(hex)),
  );
  const { position, color } = _dome.geometry.attributes;
  const tone = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const k = clamp((position.getY(i) / 120) * 2.6 + 0.04, 0, 1) * 2;
    const low = k < 1;
    tone
      .copy(low ? stops[2] : stops[1])
      .lerp(low ? stops[1] : stops[0], low ? k : k - 1)
      .toArray(color.array, i * 3);
  }
  color.needsUpdate = true;
  scene.fog.color.copy(stops[2]).lerp(stops[1], 0.35);
  scene.fog.near = 20;
  scene.fog.far = 74;
  scene.background.copy(scene.fog.color);
  const { side = 0.75, night = false } = light;
  const up = light.high ?? high;
  Object.assign(_sunDisc.userData, { high: up, side, night });
  _sunDisc.material.color.set(night ? '#cfd8ff' : WHITE);
  _sunDisc.scale.setScalar(night ? 0.62 : 1);
  _starry.visible = night;
  if (light.sun) sun.color.set(light.sun);
  else sun.color.set('#fff1dc').lerp(stops[2], 0.4);
  sun.intensity = SUN * (light.strong ?? 1);
  _air.color.set(light.air ?? '#fff2f4');
  _air.intensity = AIR * (light.soft ?? 1);
  sunAt.x = side * 12;
  sunAt.y = 5 + (light.high ?? 0.82) * 11;
  _paperTone.set('#e9e6ef').lerp(new THREE.Color(light.air ?? '#e9e6ef'), 0.28);
}

// Whatever stands between the camera and somebody you have to see opens there: its points are left out in a soft round
// patch, like paper held to the light. _open holds up to two such places: where, and how strongly (w, from 0 to 1).
const _open = { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] };
const _openWide = { value: 1 };
function opens(material, above = -9) {
  const from = { value: above }; // only what is higher than this opens: of the ground, what rises
  material.userData.above = from;
  material.onBeforeCompile = shader => {
    shader.uniforms.openAt = _open;
    shader.uniforms.openWide = _openWide;
    shader.uniforms.openAbove = from;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 at_ = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        at_ = instanceMatrix * at_;
      #endif
      vAt = (modelMatrix * at_).xyz;`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'varying vec3 vAt;\nuniform vec4 openAt[2];\nuniform float openWide;\nuniform float openAbove;\nvoid main() {',
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float gone = 0.0;
        for (int i = 0; i < 2; i++) {
          vec4 o = openAt[i];
          float before = vAt.z - o.z;
          if (o.w <= 0.0 || before <= 0.0 || vAt.y < openAbove) continue;
          // Where the line from the camera through this point passes the one behind it.
          vec2 off = mix(cameraPosition, vAt, (o.z - cameraPosition.z) / (vAt.z - cameraPosition.z)).xy - o.xy;
          float far = length(off / vec2(1.05, 1.45)) / openWide;
          gone = max(gone, o.w * (1.0 - smoothstep(0.8, 1.15, far)) * smoothstep(0.0, 0.03, before));
        }
        if (gone > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) + 0.001) discard;`,
      );
  };
  return material;
}

// Opens what stands in front of these figures (or spots); soon: how far towards that in this picture, 1 is at once.
function openFor(all, soon, wide = 1) {
  _openWide.value = wide;
  _open.value.forEach((o, i) => {
    const on = all[i];
    if (on) o.set(on.x, on.y, on.z, o.w);
    o.w += ((on ? 1 : 0) - o.w) * soon;
  });
}

// Many small things of one shape and one material, each with its own place and colour.
function scatter(group, geometry, material, all, shadow = false) {
  if (!all.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, all.length);
  const m = new THREE.Object3D();
  const color = new THREE.Color();
  all.forEach(({ x, y = 0, z, s = 1, sy = s, turn = 0, tilt = 0, tint }, i) => {
    m.position.set(x, y, z);
    m.rotation.set(tilt, turn, 0);
    m.scale.set(s, sy, s);
    m.updateMatrix();
    mesh.setMatrixAt(i, m.matrix);
    mesh.setColorAt(i, color.set(tint));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
}

const solid = (group, geometry, color, [x, y, z], turn = 0) => {
  const mesh = new THREE.Mesh(geometry, color.isMaterial ? color : _plain(color));
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
};

const _scrapAll = group => {
  scene.remove(group);
  group.traverse(o => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose?.();
    o.dispose?.();
  });
};

const COLOURS = {
  grass: '#7fc48a',
  path: '#e6c79a',
  water: '#7ccfd8',
  leaf: '#4fa888',
  flower: '#ff9fb2',
  hill: '#8f9fd0',
  crop: '#8fc062',
};

const WHITE = '#ffffff';
const _hues = now => Object.fromEntries(Object.entries({ ...COLOURS, ...now.ground }).map(([k, v]) => [k, toned(v, 0.07)]));

// The ground, as one surface of small flat triangles.
function layGround(EDGE, high, wide, lift, tileColor, land) {
  const heights = new Map();
  const hueAt = new Map();
  const spots_ = [];
  const tints = [];
  for (let y = -EDGE; y <= high + EDGE; y++)
    for (let x = -EDGE; x <= wide + EDGE; x++) {
      const four = [
        [x - 1, y - 1],
        [x, y - 1],
        [x - 1, y],
        [x, y],
      ];
      const l = four.map(([i, j]) => lift(i, j));
      const sum = new THREE.Color(0, 0, 0);
      for (const [i, j] of four) sum.add(tileColor(i, j));
      heights.set(
        `${x},${y}`,
        Math.min(...l) < 0 ? (l.every(v => v < 0) ? -0.5 : -0.16) : l.includes(0) ? 0 : (l[0] + l[1] + l[2] + l[3]) / 4,
      );
      hueAt.set(`${x},${y}`, sum.multiplyScalar(0.25));
    }
  for (let y = -EDGE; y < high + EDGE; y++)
    for (let x = -EDGE; x < wide + EDGE; x++) {
      const mine = tileColor(x, y);
      const light_ = 0.94 + _noise(x * 7, y * 5) * 0.11;
      const q = [
        [x, y],
        [x, y + 1],
        [x + 1, y + 1],
        [x + 1, y],
      ].map(([i, j]) => [
        i - 0.5,
        heights.get(`${i},${j}`),
        j - 0.5,
        hueAt.get(`${i},${j}`).clone().lerp(mine, 0.45).multiplyScalar(light_),
      ]);
      for (const i of (x + y) & 1 ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3]) {
        spots_.push(q[i][0], q[i][1], q[i][2]);
        tints.push(q[i][3].r, q[i][3].g, q[i][3].b);
      }
    }
  const earth = new THREE.BufferGeometry();
  earth.setAttribute('position', new THREE.Float32BufferAttribute(spots_, 3));
  earth.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  earth.computeVertexNormals();
  const floor = new THREE.Mesh(earth, opens(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), 0.25));
  floor.receiveShadow = true;
  floor.userData.ground = true;
  land.add(floor);
}

// Water, with light moving on it.
function layWater(hue, wide, high, area, land) {
  const pen = document.createElement('canvas').getContext('2d');
  pen.canvas.width = pen.canvas.height = 256;
  pen.fillStyle = hue.water;
  pen.fillRect(0, 0, 256, 256);
  pen.strokeStyle = blend(hue.water, WHITE, 0.55);
  pen.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = _noise(i, 1) * 256;
    const y = _noise(i, 2) * 256;
    const l = 12 + _noise(i, 3) * 26;
    pen.lineWidth = 2 + _noise(i, 4) * 2;
    for (const [dx, dy] of [
      [0, 0],
      [256, 0],
      [-256, 0],
      [0, 256],
      [0, -256],
    ]) {
      pen.beginPath();
      pen.moveTo(x + dx, y + dy);
      pen.quadraticCurveTo(x + dx + l / 2, y + dy - 6, x + dx + l, y + dy);
      pen.stroke();
    }
  }
  _ripples = new THREE.CanvasTexture(pen.canvas);
  _ripples.colorSpace = THREE.SRGBColorSpace;
  _ripples.wrapS = _ripples.wrapT = THREE.RepeatWrapping;
  _ripples.repeat.set(wide / 5, high / 5);
  const pond = new THREE.Mesh(
    new THREE.PlaneGeometry(wide, high + 2),
    new THREE.MeshStandardMaterial({ map: _ripples, roughness: 0.35, transparent: true, opacity: 0.9 }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(wide / 2 - 0.5, -0.13, high / 2 + 0.5);
  pond.receiveShadow = true;
  pond.userData.ground = true;
  if (area.map.some(row => [...row].some(char => ['water', 'bridge'].includes(area.legend[char])))) land.add(pond);
}

// Grass, flowers and reeds of one tile.
function growPlants(here, chance, grown, spot, hue) {
  if (here === 'grass' || here === 'flowers' || here === 'reeds')
    for (let n = 0; n < 3; n++)
      if (chance(20 + n) > 0.35)
        grown.blades.push({
          ...spot(30 + n),
          y: 0.1,
          s: 0.7 + chance(n) * 0.7,
          turn: chance(n) * 6,
          tint: blend(hue.grass, chance(n + 40) > 0.5 ? hue.leaf : WHITE, 0.24),
        });
  if (here === 'flowers' || (here === 'grass' && chance(50) > 0.82))
    for (let n = 0; n < (here === 'flowers' ? 8 : 2); n++) {
      const at = spot(60 + n);
      const h = 0.2 + chance(70 + n) * 0.2;
      grown.stems.push({ ...at, y: h / 2, s: 1, sy: h, tint: hue.leaf });
      grown.blooms.push({
        ...at,
        y: h,
        s: 0.8 + chance(80 + n) * 0.5,
        turn: chance(n) * 6,
        tint: [hue.flower, WHITE, '#ffe08a', blend(hue.flower, '#8a6bff', 0.55)][Math.floor(chance(90 + n) * 4)],
      });
    }
  if (here === 'reeds')
    for (let n = 0; n < 7; n++) {
      const at = spot(100 + n);
      const h = 0.6 + chance(110 + n) * 0.6;
      grown.reeds.push({ ...at, y: h / 2, sy: h, tint: blend(hue.leaf, hue.path, chance(n) * 0.5) });
      if (chance(120 + n) > 0.5) grown.tips.push({ ...at, y: h, tint: '#8a5a3c' });
    }
}

// Rocks, walls and pots of one tile.
function layStones(here, chance, grown, spot, style, x, y, hue) {
  if (here === 'rock' || (here === 'water' && chance(8) > 0.93))
    grown.rocks.push({
      ...spot(3),
      y: here === 'rock' ? 0.22 : -0.1,
      s: here === 'rock' ? 0.55 + chance(4) * 0.3 : 0.24,
      turn: chance(5) * 6,
      tint: ROCK[style] ?? '#a9a6bd',
    });
  if (here === 'wall')
    for (const h of [0, 1])
      for (const k of [-0.25, 0.25])
        grown.blocks.push({
          x: x + k + h * 0.12 - 0.06,
          z: y,
          y: 0.17 + h * 0.3,
          turn: (chance(h + k) - 0.5) * 0.12,
          tint: blend(ROCK[style] ?? '#c9bfae', WHITE, chance(h * 3 + k) * 0.25),
        });
  if (here === 'pot')
    for (let n = 0; n < 3; n++)
      grown.pots.push({
        ...spot(160 + n),
        y: 0.2,
        s: 0.6 + chance(170 + n) * 0.5,
        turn: chance(n) * 6,
        tint: blend(['#c8744a', '#a5553a', '#d9a066'][n], hue.crop, 0.2),
      });
}

function putFence(here, grown, x, y, kind) {
  if (here === 'fence') {
    grown.posts.push({ x, z: y, y: 0.32, tint: '#c79a6a' });
    for (const h of [0.26, 0.5]) {
      if (kind(x + 1, y) === 'fence') grown.rails.push({ x: x + 0.5, z: y, y: h, tint: '#dcb384' });
      if (kind(x, y + 1) === 'fence') grown.rails.push({ x, z: y + 0.5, y: h, turn: Math.PI / 2, tint: '#dcb384' });
    }
  }
}

function growBarley(here, chance, grown, x, y, hue) {
  if (here === 'barley')
    for (let n = 0; n < 16; n++) {
      const h = 0.5 + chance(130 + n) * 0.35;
      grown.corn.push({
        x: x - 0.4 + (n % 4) * 0.27 + chance(n) * 0.08,
        z: y - 0.4 + Math.floor(n / 4) * 0.27,
        y: h / 2,
        s: 1,
        sy: h,
        tilt: (chance(140 + n) - 0.5) * 0.3,
        tint: blend(hue.crop, chance(150 + n) > 0.5 ? WHITE : hue.path, 0.28),
      });
    }
}

function putSign(here, land, x, y) {
  if (here === 'sign') {
    solid(land, new THREE.CylinderGeometry(0.06, 0.07, 1), '#9a7048', [x, 0.5, y]);
    solid(land, new THREE.BoxGeometry(1, 0.5, 0.09), '#e3bd88', [x, 0.98, y + 0.05], 0.1);
    for (const [h, l] of [
      [1.05, 0.7],
      [0.92, 0.5],
    ])
      solid(land, new THREE.BoxGeometry(l, 0.05, 0.03), '#8a5a3c', [x, h, y + 0.12], 0.1);
  }
}

function putLamp(here, land, x, y, grown, style) {
  if (here === 'lamp') {
    solid(land, new THREE.CylinderGeometry(0.05, 0.08, 1.7), '#5a5470', [x, 0.85, y]);
    grown.lights.push({ x, z: y, y: 1.8, s: style === 'market' ? 1.5 : 1.1, tint: style === 'market' ? '#ff6a4a' : '#ffe2a0', far: 2.6 });
  }
}

// Draws what has been collected.
function drawGrown(land, grown, glow) {
  const one = _plain(WHITE);
  scatter(land, new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6), one, grown.trunks, true);
  scatter(land, new THREE.IcosahedronGeometry(1, 1), one, grown.crowns, true);
  scatter(land, new THREE.ConeGeometry(0.07, 0.26, 4), one, grown.blades);
  scatter(land, new THREE.CylinderGeometry(0.012, 0.016, 1, 4), one, grown.stems);
  scatter(land, new THREE.DodecahedronGeometry(0.085), one, grown.blooms);
  scatter(land, new THREE.CylinderGeometry(0.018, 0.03, 1, 4), one, grown.reeds);
  scatter(land, new THREE.CylinderGeometry(0.045, 0.045, 0.24, 6), one, grown.tips);
  scatter(land, new THREE.DodecahedronGeometry(0.6), one, grown.rocks, true);
  scatter(land, new THREE.BoxGeometry(0.12, 0.7, 0.12), one, grown.posts, true);
  scatter(land, new THREE.BoxGeometry(1, 0.07, 0.05), one, grown.rails);
  scatter(land, new THREE.ConeGeometry(0.055, 1, 4), one, grown.corn);
  scatter(land, new THREE.BoxGeometry(1.06, 0.08, 0.21), one, grown.planks);
  scatter(land, new THREE.BoxGeometry(0.5, 0.3, 0.42), one, grown.blocks, true);
  scatter(
    land,
    new THREE.LatheGeometry(
      [
        [0, -0.3],
        [0.2, -0.3],
        [0.32, -0.02],
        [0.24, 0.22],
        [0.15, 0.27],
        [0.2, 0.36],
      ].map(([a, b]) => new THREE.Vector2(a, b)),
      10,
    ),
    _plain(WHITE, { side: THREE.DoubleSide }),
    grown.pots,
    true,
  );
  shine(land, grown.lights, glow);
}

function hangMist(now, wide, high, land) {
  if (now.mist > 0) {
    const map = _soft(128, [
      [0, 'rgba(255,255,255,.85)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    const veil = new THREE.Color(toned(now.sky.at(-1), 0.05)).lerp(new THREE.Color(WHITE), 0.35);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 2),
        new THREE.MeshBasicMaterial({
          map,
          color: veil,
          transparent: true,
          opacity: now.mist * (0.22 + _noise(i, 5) * 0.2),
          depthWrite: false,
        }),
      );
      m.position.set(_noise(i, 6) * wide, 0.45 + _noise(i, 7) * 0.5, _noise(i, 8) * high);
      m.userData = { x: m.position.x, speed: 0.1 + _noise(i, 9) * 0.2, i };
      _mists.push(m);
      land.add(m);
    }
  }
}

function buildLand(content, g) {
  if (_land) _scrapAll(_land);
  const area = content.areas.get(g.area);
  const now = mood(content, g);
  const hue = _hues(now);
  const wide = area.map[0].length;
  const high = area.map.length;
  const land = (_land = new THREE.Group());
  const EDGE = 9;
  _mists = [];
  _turning = [];
  _clockHands = null;
  const kind = (x, y) => {
    const t = area.legend[area.map[y]?.[x]] ?? 'hill';
    return t.includes(':') ? 'grass' : t;
  };
  const style = area.style ?? 'village';
  const glow = now.light.glow ?? 0;
  paintSky(now.sky, now.light, now.going ? 1 : 0);
  // The ground: a corner between tiles takes a little from each, so nothing looks square.
  const bare = {
    path: hue.path,
    bridge: hue.water,
    water: blend(hue.water, hue.grass, 0.25),
    reeds: blend(hue.grass, hue.water, 0.35),
    hill: blend(hue.hill, hue.grass, 0.14),
    barley: blend(hue.crop, hue.path, 0.45),
    house: hue.path,
    mill: hue.path,
    clock: hue.path,
    sand: hue.path,
    camp: hue.path,
    wall: hue.path,
    kiln: hue.path,
    pot: hue.path,
    stall: hue.path,
    well: hue.path,
  };
  const tileColor = (x, y) => new THREE.Color(bare[kind(x, y)] ?? hue.grass);
  const near = high - 1;
  const lift = (x, y) => {
    const t = kind(x, y);
    if (t === 'water' || t === 'bridge') return -0.42;
    if (t !== 'hill') return 0;
    if (style === 'dial') return -4;
    const out = Math.max(0, -x, -y, x - wide + 1, y - near);
    const k = y >= near ? 0.12 : 0.32;
    const step = v => (style === 'terrace' ? Math.round(v / 0.55) * 0.55 : style === 'town' ? Math.min(1.5, v) : v);
    return step((y >= near ? 0.3 : 0.9) + _noise(x, y) * (y >= near ? 0.4 : 0.9) + out * k + _noise(x * 3, y) * out * k * 0.8);
  };
  layGround(EDGE, high, wide, lift, tileColor, land);
  layWater(hue, wide, high, area, land);

  // Everything small and many of a kind is collected first, and then drawn with one call for each kind.
  const grown = {
    trunks: [],
    crowns: [],
    blades: [],
    stems: [],
    blooms: [],
    reeds: [],
    tips: [],
    rocks: [],
    posts: [],
    rails: [],
    corn: [],
    planks: [],
    lights: [],
    blocks: [],
    pots: [],
  };
  for (let y = -EDGE; y < high + EDGE; y++)
    for (let x = -EDGE; x < wide + EDGE; x++) {
      const here = kind(x, y);
      const chance = n => _noise(x * 13 + n, y * 17 + n * 3);
      const spot = n => ({ x: x + (chance(n) - 0.5) * 0.9, z: y + (chance(n + 0.5) - 0.5) * 0.9 });
      const outside = x < 0 || y < 0 || x >= wide || y >= high;
      if (here === 'trees' || (here === 'hill' && style !== 'dial' && chance(9) > (outside ? 0.72 : 0.5) && y < near))
        plant(
          style,
          grown,
          spot(2),
          here === 'hill' ? lift(x, y) * 0.82 : 0,
          0.66 + chance(1) * 0.36,
          blend(here === 'hill' ? blend(hue.leaf, hue.hill, 0.45) : hue.leaf, chance(3) > 0.5 ? hue.grass : hue.hill, chance(4) * 0.4),
          chance,
        );
      if (outside) continue;
      growPlants(here, chance, grown, spot, hue);
      layStones(here, chance, grown, spot, style, x, y, hue);
      putFence(here, grown, x, y, kind);
      growBarley(here, chance, grown, x, y, hue);
      if (here === 'bridge')
        for (let n = 0; n < 4; n++)
          grown.planks.push({ x, z: y - 0.375 + n * 0.25, y: 0, tint: blend('#c99a6c', WHITE, chance(n) * 0.25) });
      putSign(here, land, x, y);
      putLamp(here, land, x, y, grown, style);
      if (here === 'stall') stall(land, x, y, chance(1) > 0.5 ? hue.flower : hue.crop, grown.lights);
      else if (here === 'well') well(land, x, y, style, hue);
      else if (here === 'kiln') oven(land, x, y, hue, grown.lights);
      if (here === 'camp') tent(land, x, y);
      else if (here === 'house') (HOUSES[style] ?? house)(land, x, y, hue, grown.lights, chance);
      else if (here === 'mill') (LANDMARKS[style] ?? mill)(land, x, y, hue, grown.lights);
      else if (here === 'clock') tower(land, x, y, now.going, TOWERS[style] ?? TOWERS.village);
    }
  drawGrown(land, grown, glow);
  land.traverse(one => {
    if (one.isMesh && !one.userData.ground && one.material.depthWrite) opens(one.material);
  });
  hangMist(now, wide, high, land);
  scene.add(land);
}

function tree(trunks, crowns, at, y, s, tone, r) {
  trunks.push({ ...at, y: y + 0.4 * s, s, tint: '#7a5a4a' });
  for (const [dy, k, n] of [
    [1.05, 0.66, 5],
    [1.6, 0.5, 6],
    [2, 0.32, 7],
  ])
    crowns.push({
      x: at.x + (r(n) - 0.5) * 0.24,
      z: at.z + (r(n + 1) - 0.5) * 0.24,
      y: y + dy * s,
      s: k * s,
      turn: r(n) * 6,
      tint: blend(tone, WHITE, dy * 0.1),
    });
}

function tent(land, x, y) {
  solid(land, new THREE.ConeGeometry(0.95, 1.35, 4), '#f0a868', [x - 0.9, 0.67, y - 0.7], Math.PI / 4);
  solid(land, new THREE.ConeGeometry(0.3, 0.8, 3), '#7a4a3a', [x - 0.9, 0.4, y - 0.12], Math.PI);
  for (let i = 0; i < 6; i++)
    solid(land, new THREE.DodecahedronGeometry(0.11), '#a9a6bd', [
      x + Math.cos((i / 6) * TAU) * 0.3,
      0.06,
      y + Math.sin((i / 6) * TAU) * 0.3,
    ]);
  const fire = solid(land, new THREE.ConeGeometry(0.17, 0.5, 6), new THREE.MeshBasicMaterial({ color: '#ffb347' }), [x, 0.3, y]);
  fire.castShadow = false;
  _turning.push(t => {
    const k = calm() ? 1 : 1 + Math.sin(t * 7) * 0.1;
    fire.scale.set(2 - k, k, 2 - k);
  });
  solid(land, new THREE.BoxGeometry(1, 0.42, 0.62), '#6f8fd8', [x + 1.15, 0.52, y - 0.75]);
  solid(land, new THREE.CylinderGeometry(0.36, 0.36, 0.98, 10), '#fff0dc', [x + 1.15, 0.78, y - 0.75]).rotation.z = Math.PI / 2;
  for (const k of [-0.32, 0.32])
    solid(land, new THREE.CylinderGeometry(0.25, 0.25, 0.07, 12), '#8a5a3c', [x + 1.15 + k, 0.26, y - 0.4]).rotation.x = Math.PI / 2;
}

function house(land, x, y) {
  const s = new THREE.Shape();
  s.moveTo(-1.05, 0);
  s.lineTo(0, 0.95);
  s.lineTo(1.05, 0);
  const top = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false });
  top.translate(0, 0, -0.8);
  solid(land, new THREE.BoxGeometry(1.7, 1.15, 1.3), '#fff0dc', [x, 0.57, y - 0.3]);
  solid(land, top, '#d8705a', [x, 1.1, y - 0.3]);
  solid(land, new THREE.BoxGeometry(0.38, 0.7, 0.06), '#8a5a3c', [x - 0.35, 0.35, y + 0.36]);
  solid(land, new THREE.BoxGeometry(0.4, 0.34, 0.06), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), [x + 0.36, 0.68, y + 0.36]);
  solid(land, new THREE.BoxGeometry(0.24, 0.7, 0.24), '#b9785f', [x + 0.55, 1.85, y - 0.5]);
}

function mill(land, x, y) {
  solid(land, new THREE.CylinderGeometry(0.75, 1.05, 2.5, 10), '#fff0dc', [x, 1.25, y - 0.4]);
  solid(land, new THREE.ConeGeometry(1, 0.95, 10), '#5f7fd0', [x, 2.95, y - 0.4]);
  solid(land, new THREE.BoxGeometry(0.45, 0.8, 0.1), '#8a5a3c', [x, 0.4, y + 0.6]);
  solid(land, new THREE.BoxGeometry(0.32, 0.32, 0.06), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), [x, 1.5, y + 0.48]);
  const sails = new THREE.Group();
  sails.position.set(x, 2.45, y + 0.62);
  land.add(sails);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2 + 0.4;
    solid(arm, new THREE.BoxGeometry(0.08, 1.6, 0.06), '#8a5a3c', [0, 0.8, 0]);
    solid(arm, new THREE.BoxGeometry(0.42, 1.1, 0.03), '#ff9f8a', [0.24, 1, 0]);
    sails.add(arm);
  }
  _turning.push(t => {
    if (!calm()) sails.rotation.z = t * 0.22;
  });
}

function tower(land, x, y, going, [body, roof, band]) {
  solid(land, new THREE.BoxGeometry(0.95, 2.6, 0.95), body, [x, 1.3, y - 0.2]);
  solid(land, new THREE.ConeGeometry(0.85, 0.9, 4), roof, [x, 3.05, y - 0.2], Math.PI / 4);
  solid(land, new THREE.BoxGeometry(1.1, 0.14, 1.1), band, [x, 1.45, y - 0.2]);
  solid(land, new THREE.CylinderGeometry(0.4, 0.4, 0.06, 24), new THREE.MeshBasicMaterial({ color: '#fff6dc' }), [
    x,
    2.05,
    y + 0.3,
  ]).rotation.x = Math.PI / 2;
  const hand = (length, wide, turn) => {
    const h = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(wide, length, 0.02), new THREE.MeshBasicMaterial({ color: '#3a3350' }));
    h.position.set(x, 2.05, y + 0.35);
    h.rotation.z = turn;
    m.position.y = length / 2;
    h.add(m);
    land.add(h);
    return h;
  };
  const short = hand(0.2, 0.06, -2.65);
  const long = hand(0.31, 0.04, 0.3);
  _clockHands = { x, y, short, long };
  if (going)
    _turning.push(t => {
      long.rotation.z = 0.3 - (Math.floor(t) * TAU) / 60;
    });
}

// ---- The other regions: what grows there, and what people have built. `lights` gathers what shines.
const ROCK = { terrace: '#a9b58c', town: '#e8dcc0', brick: '#b0694e', city: '#6d6390', market: '#4a4f86', dial: '#c9a24e' };
const TOWERS = {
  village: ['#e8d6c4', '#4f9fa8', '#c9a98c'],
  terrace: ['#e6ecc8', '#5b9a4a', '#a9b58c'],
  town: ['#fffaf0', '#f0b92e', '#e8dcc0'],
  brick: ['#b0583c', '#5a3a34', '#d99a6c'],
  city: ['#584c86', '#2f2950', '#e0b35a'],
  market: ['#333a72', '#c8412f', '#7f86c8'],
  dial: ['#d9b45e', '#8a6a34', '#fff0c0'],
};

const GLASS = color => new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.55, roughness: 0.2, flatShading: true });
const lit = color => new THREE.MeshBasicMaterial({ color });
function plant(style, { trunks, crowns, blooms, lights }, at, y, size, tone, chance) {
  const trunk = (high, tint = '#7a5a4a') => trunks.push({ ...at, y: y + 0.45 * high * size, s: size, sy: high * size, tint });
  const ball = (up, wide, high, tint, side = 0) =>
    crowns.push({ x: at.x + side, z: at.z, y: y + up * size, s: wide * size, sy: high * size, turn: chance(6) * 6, tint });
  if (style === 'terrace') {
    trunk(1.2);
    ball(1.45, 0.72, 0.66, blend(tone, '#e8f08a', 0.12));
    for (let n = 0; n < 6; n++) {
      const a = n * 1.05 + chance(n);
      blooms.push({
        x: at.x + Math.cos(a) * 0.62 * size,
        z: at.z + Math.abs(Math.sin(a)) * 0.6 * size,
        y: y + (1.15 + chance(n + 3) * 0.6) * size,
        s: 1.5,
        tint: '#ffe14f',
      });
    }
  } else if (style === 'town') {
    trunk(0.7);
    ball(1.35, 0.34, 1.2, blend(tone, '#5f8a4a', 0.35));
  } else if (style === 'brick') {
    trunk(1.5, '#5a3a34');
    ball(1.5, 0.52, 0.8, tone);
    ball(2.1, 0.32, 0.6, blend(tone, '#ffd27a', 0.22), 0.08);
  } else if (style === 'city') {
    trunk(1.9, '#3a3054');
    ball(1.85, 0.86, 0.42, tone);
    ball(2.2, 0.5, 0.3, blend(tone, '#ffd08a', 0.16));
  } else if (style === 'market') {
    trunk(1.8, '#2a2a4c');
    ball(1.9, 0.6, 0.5, tone);
    if (chance(8) > 0.45)
      lights.push({
        x: at.x + 0.42 * size,
        z: at.z + 0.35,
        y: y + 1.25 * size,
        s: 0.8,
        tint: chance(9) > 0.4 ? '#ff6a4a' : '#ffc46a',
        far: 1.4,
      });
  } else if (style === 'dial') {
    trunk(2.6, '#c9a24e');
    ball(2.6, 0.24, 0.24, HOURS[DIAL[Math.floor(chance(4) * 6) % 6]][0]);
  } else tree(trunks, crowns, at, y, size, tone, chance);
}

// Everything that shines: the lamp itself, a halo, and a pool of light on the ground when it is dark enough.
let _halo = null;
function shine(land, lights, glow) {
  if (!lights.length) return;
  scatter(land, new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial({ color: WHITE }), lights);
  if (!glow) return;
  _halo ??= _soft(64, [
    [0, 'rgba(255,255,255,1)'],
    [0.4, 'rgba(255,255,255,.35)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  const map = _halo.clone();
  const light_ = (opacity, wide) => {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    return new THREE.InstancedMesh(
      plane,
      opens(
        new THREE.MeshBasicMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      ),
      wide.length,
    );
  };
  const pools = light_(glow * 0.5, lights);
  const halos = light_(glow * 0.55, lights);
  const holder = new THREE.Object3D();
  const tone = new THREE.Color();
  map.needsUpdate = true;
  lights.forEach(({ x, y, z, tint, far = 2, s = 1 }, i) => {
    holder.rotation.set(0, 0, 0);
    holder.position.set(x, 0.04 + (i % 7) * 0.004, z + 0.2);
    holder.scale.set(far * 2, 1, far * 2);
    holder.updateMatrix();
    pools.setMatrixAt(i, holder.matrix);
    pools.setColorAt(i, tone.set(tint));
    holder.rotation.set(Math.PI / 2, 0, 0);
    holder.position.set(x, y, z + 0.1);
    holder.scale.setScalar(1.7 * s);
    holder.updateMatrix();
    halos.setMatrixAt(i, holder.matrix);
    halos.setColorAt(i, tone);
  });
  for (const mesh of [pools, halos]) {
    mesh.frustumCulled = false;
    land.add(mesh);
  }
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const window_ = (land, x, y, z, w = 0.26, h = 0.34) => solid(land, box(w, h, 0.05), lit('#ffd98a'), [x, y, z]);
const HOUSES = {
  // A glasshouse with a low wall and a garden on its roof.
  terrace(land, x, y, hue) {
    solid(land, box(1.7, 0.45, 1.3), '#d9d8b4', [x, 0.22, y - 0.3]);
    solid(land, box(1.56, 0.8, 1.16), GLASS('#cdf2d8'), [x, 0.85, y - 0.3]);
    const arch = tube(0.58, 0.58, 1.56, 12);
    arch.rotateZ(Math.PI / 2);
    solid(land, arch, GLASS('#dff8dc'), [x, 1.22, y - 0.3]);
    for (const k of [-0.78, 0, 0.78]) {
      const rib = new THREE.TorusGeometry(0.59, 0.035, 5, 14, Math.PI);
      rib.rotateY(Math.PI / 2);
      solid(land, rib, '#5b9a4a', [x + k, 1.22, y - 0.3]);
      solid(land, box(0.07, 0.8, 0.07), '#5b9a4a', [x + k, 0.85, y + 0.28]);
    }
    for (let n = 0; n < 5; n++)
      solid(land, new THREE.IcosahedronGeometry(0.2 + _noise(x, n) * 0.12, 1), n % 2 ? hue.leaf : hue.flower, [
        x - 0.6 + n * 0.3,
        0.7,
        y - 0.35,
      ]);
  },
  // White cubes, one on another, with a dome or an awning.
  town(land, x, y, hue, lights, r) {
    solid(land, box(1.7, 1.25, 1.35), '#fffaf0', [x, 0.62, y - 0.3]);
    solid(land, box(1.78, 0.12, 1.43), '#efe4cc', [x, 1.28, y - 0.3]);
    solid(land, box(0.42, 0.75, 0.06), '#e6a51f', [x - 0.4, 0.37, y + 0.39]);
    solid(land, box(0.34, 0.4, 0.06), '#5f8fc0', [x + 0.38, 0.72, y + 0.39]);
    if (r(1) > 0.5) solid(land, new THREE.SphereGeometry(0.52, 14, 8, 0, TAU, 0, Math.PI / 2), '#f0b92e', [x, 1.33, y - 0.3]);
    else {
      solid(land, box(0.9, 0.75, 0.8), '#fffaf0', [x + 0.3, 1.7, y - 0.45]);
      solid(land, box(0.96, 0.1, 0.86), '#efe4cc', [x + 0.3, 2.1, y - 0.45]);
    }
    const shade = solid(land, box(0.9, 0.05, 0.5), hue.flower, [x + 0.38, 1.02, y + 0.6]);
    shade.rotation.x = 0.35;
  },
  // A workshop of brick with a tall chimney and a warm door.
  brick(land, x, y, hue, lights) {
    const s = new THREE.Shape();
    s.moveTo(-1, 0);
    s.lineTo(-0.2, 0.75);
    s.lineTo(1, 0);
    const top = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false });
    top.translate(0, 0, -0.75);
    solid(land, box(1.8, 1.1, 1.3), '#b0583c', [x, 0.55, y - 0.3]);
    solid(land, box(1.84, 0.1, 1.34), '#d99a6c', [x, 0.75, y - 0.3]);
    solid(land, top, '#5a3a34', [x, 1.1, y - 0.3]);
    solid(land, tube(0.16, 0.24, 1.9, 8), '#9a4a34', [x + 0.6, 1.95, y - 0.6]);
    solid(land, tube(0.2, 0.2, 0.14, 8), '#3f2a28', [x + 0.6, 2.9, y - 0.6]);
    window_(land, x - 0.4, 0.36, y + 0.36, 0.5, 0.62);
    window_(land, x + 0.4, 0.42, y + 0.36, 0.34, 0.3);
    lights.push({ x: x - 0.4, z: y + 0.6, y: 0.3, s: 0.1, tint: hue.crop, far: 1.5 });
  },
  // A tall narrow house, more window than wall.
  city(land, x, y, hue, lights, r) {
    const high = 2.1 + r(2) * 0.9;
    const wall = ['#6a5aa0', '#574a8a', '#7a64a4'][Math.floor(r(3) * 3)];
    solid(land, box(1.5, high, 1.2), wall, [x, high / 2, y - 0.35]);
    solid(land, new THREE.ConeGeometry(1.12, 1.15, 4), '#2f2950', [x, high + 0.57, y - 0.35], Math.PI / 4);
    solid(land, box(0.36, 0.66, 0.06), '#2f2950', [x, 0.33, y + 0.27]);
    for (let row = 0; row < Math.floor(high / 0.7); row++)
      for (const k of [-0.45, 0.45])
        if (r(10 + row * 2 + k) > 0.3) window_(land, x + k, 0.75 + row * 0.66, y + 0.26);
        else solid(land, box(0.26, 0.34, 0.05), '#3d3468', [x + k, 0.75 + row * 0.66, y + 0.26]);
    lights.push({ x: x + 0.34, z: y + 0.4, y: 1.05, s: 0.45, tint: '#ffcf7a', far: 1.7 });
  },
  // A round striped tent.
  market(land, x, y, hue, lights, r) {
    const cloth_ = r(1) > 0.5 ? '#c8412f' : '#5a4fa8';
    for (let n = 0; n < 12; n++) {
      solid(land, new THREE.CylinderGeometry(0.92, 1, 1.1, 1, 1, false, (n / 12) * TAU, TAU / 12), n % 2 ? cloth_ : '#e8d8c0', [
        x,
        0.55,
        y - 0.3,
      ]);
      solid(land, new THREE.ConeGeometry(1.16, 0.95, 1, 1, false, (n / 12) * TAU, TAU / 12), n % 2 ? '#e8d8c0' : cloth_, [
        x,
        1.57,
        y - 0.3,
      ]);
    }
    window_(land, x, 0.42, y + 0.72, 0.42, 0.78);
    solid(land, new THREE.SphereGeometry(0.1), '#ffd36e', [x, 2.1, y - 0.3]);
    lights.push({ x: x + 0.55, z: y + 0.75, y: 1.15, s: 0.8, tint: '#ff6a4a', far: 1.8 });
  },
  // A drum of brass with a toothed edge: part of the works.
  dial(land, x, y) {
    solid(land, tube(0.9, 1, 0.9, 24), '#b08a3e', [x, 0.45, y - 0.2]);
    const wheel = new THREE.Group();
    wheel.position.set(x, 1.02, y - 0.2);
    land.add(wheel);
    solid(wheel, tube(0.75, 0.75, 0.22, 24), '#e0bd66', [0, 0, 0]);
    solid(wheel, tube(0.2, 0.2, 0.5, 12), '#6f5426', [0, 0.1, 0]);
    for (let n = 0; n < 10; n++) {
      const a = (n / 10) * TAU;
      solid(wheel, box(0.24, 0.2, 0.2), '#e0bd66', [Math.cos(a) * 0.84, 0, Math.sin(a) * 0.84], -a);
    }
    _turning.push(t => {
      if (!calm()) wheel.rotation.y = ((Math.floor(t) * TAU) / 40) * ((x + y) % 2 ? 1 : -1);
    });
  },
};

const LANDMARKS = {
  // Water steps: three basins, each filling the next.
  terrace(land, x, y, hue) {
    for (const [r, h, k] of [
      [1.05, 0.5, 0],
      [0.75, 1, -0.2],
      [0.45, 1.5, -0.4],
    ]) {
      solid(land, tube(r, r * 1.05, h, 14), '#d9d8b4', [x, h / 2, y - 0.2 + k]);
      solid(land, tube(r * 0.86, r * 0.86, 0.04, 14), hue.water, [x, h + 0.01, y - 0.2 + k]);
    }
  },
  // A sundial as tall as a house. At noon its shadow is almost nothing.
  town(land, x, y) {
    solid(land, tube(1.05, 1.15, 0.3, 24), '#efe4cc', [x, 0.15, y - 0.2]);
    solid(land, new THREE.ConeGeometry(0.42, 3, 4), '#f0b92e', [x, 1.8, y - 0.2], Math.PI / 4);
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * TAU;
      solid(land, box(0.1, 0.05, 0.2), '#8a6a34', [x + Math.cos(a) * 0.88, 0.32, y - 0.2 + Math.sin(a) * 0.88], -a + Math.PI / 2);
    }
  },
  // The great kiln: a bottle of brick, burning since the day stopped.
  brick(land, x, y, hue, lights) {
    solid(
      land,
      new THREE.LatheGeometry(
        [
          [1.25, 0],
          [1.35, 0.7],
          [1.15, 1.6],
          [0.6, 2.6],
          [0.42, 3.3],
          [0.5, 3.5],
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        18,
      ),
      _plain('#a84f36', { side: THREE.DoubleSide }),
      [x, 0, y - 0.6],
    );
    for (const h of [0.7, 1.6])
      solid(land, new THREE.TorusGeometry(h === 0.7 ? 1.36 : 1.16, 0.06, 6, 24), '#d99a6c', [x, h, y - 0.6]).rotation.x = Math.PI / 2;
    solid(land, box(0.7, 0.8, 0.1), lit(hue.crop), [x, 0.42, y + 0.74]);
    lights.push({ x, z: y + 1, y: 0.45, s: 0.2, tint: hue.crop, far: 3 });
  },
  // The lamp house of the city.
  city(land, x, y, hue, lights) {
    solid(land, tube(0.5, 0.85, 3.2, 8), '#574a8a', [x, 1.6, y - 0.3]);
    solid(land, tube(0.75, 0.75, 0.14, 8), '#e0b35a', [x, 3.2, y - 0.3]);
    solid(land, tube(0.42, 0.42, 0.6, 8), lit('#ffe2a0'), [x, 3.55, y - 0.3]);
    solid(land, new THREE.ConeGeometry(0.7, 0.6, 8), '#2f2950', [x, 4.1, y - 0.3]);
    lights.push({ x, z: y + 0.2, y: 3.5, s: 2.4, tint: '#ffcf7a', far: 3.4 });
  },
  // A mast of paper lanterns.
  market(land, x, y, hue, lights) {
    solid(land, tube(0.08, 0.14, 4), '#2a2a4c', [x, 2, y]);
    for (let n = 0; n < 9; n++) {
      const a = n * 2.1;
      const up = 3.7 - n * 0.33;
      const out = 0.25 + n * 0.11;
      const at = [x + Math.cos(a) * out, up, y + Math.sin(a) * out];
      solid(land, new THREE.SphereGeometry(0.24, 10, 7), lit(n % 3 ? '#ff6a4a' : '#ffc46a'), at).castShadow = false;
      if (n % 2) lights.push({ x: at[0], y: at[1], z: at[2], s: 0.9, tint: '#ff7a55', far: 1.6 });
    }
  },
  // One of the six hands, standing on its point.
  dial(land, x, y) {
    solid(land, tube(0.5, 0.6, 0.3, 24), '#8a6a34', [x, 0.15, y]);
    solid(land, box(0.22, 3, 0.1), '#fff0c0', [x, 1.8, y]);
    solid(land, new THREE.ConeGeometry(0.42, 0.9, 4), '#fff0c0', [x, 3.6, y], Math.PI / 4);
    solid(land, new THREE.TorusGeometry(0.34, 0.09, 8, 20), '#d9b45e', [x, 1.1, y]);
  },
};

function stall(land, x, y, cloth_, lights) {
  solid(land, box(0.92, 0.5, 0.6), '#8a5f44', [x, 0.25, y]);
  for (const k of [-0.42, 0.42]) solid(land, box(0.06, 1.35, 0.06), '#6a4a3a', [x + k, 0.67, y - 0.25]);
  for (let n = 0; n < 5; n++) {
    const strip = solid(land, box(0.2, 0.05, 0.85), n % 2 ? '#fff0dc' : cloth_, [x - 0.4 + n * 0.2, 1.38, y]);
    strip.rotation.x = 0.22;
  }
  for (let n = 0; n < 4; n++)
    solid(land, new THREE.IcosahedronGeometry(0.09, 1), ['#ffcf5a', '#e88a5a', '#7fe0e0', '#b46ad0'][n], [
      x - 0.3 + n * 0.2,
      0.58,
      y + 0.08,
    ]);
  lights.push({ x: x + 0.38, z: y + 0.3, y: 1.12, s: 0.5, tint: '#ffb46a', far: 1.3 });
}

function well(land, x, y, style, hue) {
  solid(land, tube(0.6, 0.66, 0.42, 16), ROCK[style] ?? '#c9bfae', [x, 0.21, y]);
  solid(land, tube(0.48, 0.48, 0.03, 16), hue.water, [x, 0.42, y]);
  solid(land, tube(0.08, 0.12, 0.75, 8), ROCK[style] ?? '#c9bfae', [x, 0.7, y]);
  const spray = solid(land, new THREE.ConeGeometry(0.2, 0.3, 8), blend(hue.water, WHITE, 0.6), [x, 1.12, y]);
  spray.rotation.x = Math.PI;
}

function oven(land, x, y, hue, lights) {
  solid(land, new THREE.SphereGeometry(0.62, 12, 8, 0, TAU, 0, Math.PI / 2), '#b0583c', [x, 0, y]);
  solid(land, tube(0.1, 0.14, 0.5, 8), '#5a3a34', [x, 0.72, y - 0.1]);
  solid(land, box(0.32, 0.3, 0.12), lit(hue.crop), [x, 0.17, y + 0.57]);
  lights.push({ x, z: y + 0.8, y: 0.18, s: 0.1, tint: hue.crop, far: 1.4 });
}

// ---- Paper figures
const _sheet = new THREE.PlaneGeometry(1, 1);
const _shade = _soft(64, [
  [0, 'rgba(30,20,60,.5)'],
  [1, 'rgba(30,20,60,0)'],
]);

const _textures = new Map();
_sheet.translate(0, 0.5 - 0.06, 0);
function pictureOf(canvas) {
  if (!_textures.has(canvas)) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    _textures.set(canvas, t);
  }
  return _textures.get(canvas);
}

// open and shut: the picture with eyes open, and with them closed.
function figure(open_, shut_ = null, size = 1.9, idle = { kind: 'breathe', speed: 1 }) {
  const group = new THREE.Group();
  const paper_ = new THREE.Mesh(
    _sheet,
    opens(new THREE.MeshBasicMaterial({ map: pictureOf(open_), alphaTest: 0.45, side: THREE.DoubleSide })),
  );
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.5),
    new THREE.MeshBasicMaterial({ map: _shade, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.setScalar(size * 0.72);
  group.add(shadow, paper_);
  scene.add(group);
  return {
    group,
    paper: paper_,
    shadow,
    size,
    idle,
    face: 1,
    faceNow: 1,
    phase: Math.random() * 6,
    blink: 2 + Math.random() * 3,
    hit: 0,
    lunge: 0,
    hop: 0,
    doze: false,
    flash: 0,
    open: open_,
    shut: shut_,
  };
}

// A faint copy of a figure, seen only where something stands in front of it.
function seenThrough(fig) {
  const ghost = new THREE.Mesh(
    _sheet,
    new THREE.MeshBasicMaterial({
      map: fig.paper.material.map,
      alphaTest: 0.2,
      opacity: 0.55,
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  ghost.renderOrder = 9;
  fig.paper.add(ghost);
  return ghost;
}

function drop(f) {
  scene.remove(f.group);
  f.paper.material.dispose();
  f.shadow.geometry.dispose();
  f.shadow.material.dispose();
}

const _paperTone = new THREE.Color('#e9e6ef');
const _hitTone = new THREE.Color('#ff9a8a');
function animate(fig, time, dt, moving = false) {
  const still = calm();
  const beat = fig.phase + time * (fig.idle.speed ?? 1);
  const ease = (k, r) => (still ? 0 : THREE.MathUtils.damp(k, 0, r, dt));
  let sy = 1;
  let y = 0;
  let tilt = 0;
  let x = 0;
  fig.lunge = ease(fig.lunge, 7);
  fig.hit = ease(fig.hit, 6);
  fig.hop = Math.max(0, fig.hop - dt * 1.6);
  fig.flash = Math.max(0, fig.flash - dt * 3);
  if (!still && !fig.doze) {
    if (moving) {
      y = Math.abs(Math.sin(time * 9)) * 0.09;
      tilt = Math.sin(time * 9) * 0.05;
    } else if (fig.idle.kind === 'float') {
      y = 0.12 + Math.sin(beat * 1.8) * 0.08;
      sy = 1 + Math.sin(beat * 3.6) * 0.015;
    } else if (fig.idle.kind === 'hop') {
      const k = Math.max(0, Math.sin(beat * 2.4));
      y = k * k * 0.1;
      sy = 1 + (k - 0.4) * 0.05;
    } else if (fig.idle.kind === 'sway') {
      tilt = Math.sin(beat * 1.6) * 0.045;
      sy = 1 + Math.sin(beat * 2.2) * 0.012;
    } else if (fig.idle.kind === 'shiver') x = Math.sin(beat * 30) * 0.008;
    else sy = 1 + Math.sin(beat * 2.2) * 0.025;
    const k = Math.sin(fig.hop * Math.PI);
    y += k * 0.7;
    sy *= 1 + k * 0.08;
  }
  if (fig.doze) {
    sy = 0.8;
    tilt = 0.1 * fig.face;
  }
  x += fig.lunge * 1.1 * fig.face - fig.hit * 0.35 * fig.face;
  fig.faceNow = still ? fig.face : THREE.MathUtils.damp(fig.faceNow, fig.face, 14, dt);
  const flat = Math.abs(fig.faceNow) < 0.08 ? 0.08 * (Math.sign(fig.faceNow) || 1) : fig.faceNow;
  fig.paper.scale.set((fig.size * flat) / Math.sqrt(sy), fig.size * sy, 1);
  fig.paper.position.set(x, y, 0);
  fig.paper.rotation.z = tilt;
  fig.shadow.position.x = x;
  fig.shadow.material.opacity = 1 - Math.min(0.7, y * 0.6);
  fig.blink -= dt;
  const closed = fig.doze || fig.hit > 0.3 || (fig.blink < 0 && !still);
  if (fig.blink < -0.13) fig.blink = 2.5 + Math.random() * 4;
  fig.paper.material.map = pictureOf(closed && fig.shut ? fig.shut : fig.open);
  fig.paper.material.color.copy(_paperTone).lerp(_hitTone, still ? 0 : fig.flash * 0.6);
}

// ---- The small round stage for matches: a dial with six marks, under the same sky.
let _ring = null;
function buildStage(content, g) {
  if (_ring) _scrapAll(_ring);
  const now = mood(content, g);
  const hue = _hues(now);
  const style = content.areas.get(g.area).style ?? 'village';
  const lights = [];
  const ring = (_ring = new THREE.Group());
  ring.position.copy(STAGE);
  solid(ring, new THREE.CircleGeometry(60, 40), hue.grass, [0, -0.12, 0]).rotation.x = -Math.PI / 2;
  solid(ring, new THREE.CylinderGeometry(5.4, 5.7, 0.3, 48), blend(hue.path, WHITE, 0.12), [0, -0.15, 0]);
  solid(ring, new THREE.TorusGeometry(4.3, 0.04, 6, 60), blend(hue.path, '#7a4a3a', 0.5), [0, 0.01, 0]).rotation.x = Math.PI / 2;
  DIAL.forEach((type, i) => {
    const a = (i / 6) * TAU - TAU / 4;
    solid(ring, new THREE.CylinderGeometry(0.34, 0.34, 0.06, 18), HOURS[type][0], [
      Math.cos(a) * 4.85,
      0.03,
      Math.sin(a) * 4.85,
    ]).castShadow = false;
  });
  const trunks = [];
  const crowns = [];
  const blades = [];
  const blooms = [];
  for (let i = 0; i < 110; i++) {
    const a = _noise(i, 31) * TAU;
    const far = 8.5 + _noise(i, 32) * 24;
    const at = { x: Math.cos(a) * far, z: Math.sin(a) * far };
    if (at.z < 2 && (style !== 'dial' || i % 3 === 0))
      plant(
        style,
        { trunks, crowns, blooms, lights },
        at,
        0,
        0.9 + _noise(i, 33) * 0.7,
        blend(hue.leaf, i % 2 ? hue.grass : hue.hill, _noise(i, 34) * 0.5),
        n => _noise(i, n),
      );
  }
  for (let i = 0; i < 300; i++) {
    const a = _noise(i, 41) * TAU;
    const far = 6 + _noise(i, 42) * 14;
    const at = { x: Math.cos(a) * far, z: Math.sin(a) * far };
    if (i % 3) blades.push({ ...at, s: 1 + _noise(i, 43), turn: i, tint: blend(hue.grass, i % 2 ? hue.leaf : WHITE, 0.24) });
    else blooms.push({ ...at, y: 0.1, s: 1.2, tint: [hue.flower, WHITE, '#ffe08a'][(i / 3) % 3] });
  }
  const one = _plain(WHITE);
  scatter(ring, new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6), one, trunks);
  scatter(ring, new THREE.IcosahedronGeometry(1, 1), one, crowns);
  scatter(ring, new THREE.ConeGeometry(0.07, 0.3, 4), one, blades);
  scatter(ring, new THREE.DodecahedronGeometry(0.085), one, blooms);
  shine(ring, lights, now.light.glow ?? 0);
  scene.add(ring);
}

// ---- Small bursts: drops, petals, rays, embers, rings and stars.
const _bits = [];
const _bitShapes = {
  drops: new THREE.IcosahedronGeometry(0.09),
  petals: new THREE.CircleGeometry(0.12, 5),
  rays: new THREE.PlaneGeometry(0.05, 0.4),
  embers: new THREE.TetrahedronGeometry(0.1),
  rings: new THREE.TorusGeometry(0.16, 0.025, 6, 18),
  stars: new THREE.OctahedronGeometry(0.1),
};

function burst(kind, color, at, n = 12) {
  if (calm()) n = Math.ceil(n / 3);
  for (let i = 0; i < n && _bits.length < 80; i++) {
    const a = (i / n) * TAU + Math.random();
    const m = new THREE.Mesh(_bitShapes[kind], new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide }));
    m.position.copy(at);
    m.rotation.z = a - Math.PI / 2;
    scene.add(m);
    _bits.push({
      m,
      vx: Math.cos(a) * (1 + Math.random()) * 1.5,
      vy: Math.sin(a) * 1.4 + 1.4,
      life: 0.7 + Math.random() * 0.3,
      spin: Math.random() * 6 - 3,
    });
  }
}

function moveBits(dt) {
  for (let i = _bits.length - 1; i >= 0; i--) {
    const b = _bits[i];
    b.life -= dt;
    if (b.life <= 0) {
      scene.remove(b.m);
      b.m.material.dispose();
      _bits.splice(i, 1);
      continue;
    }
    b.vy -= dt * 3;
    b.m.position.x += b.vx * dt;
    b.m.position.y += b.vy * dt;
    b.m.rotation.z += b.spin * dt;
    b.m.material.opacity = Math.min(1, b.life * 2.5);
  }
}

function moveWorld(t) {
  _dome.position.set(camera.position.x, 0, camera.position.z);
  _sunDisc.position.set(
    camera.position.x + _sunDisc.userData.side * 35,
    (_sunDisc.userData.night ? 17 : 10) + _sunDisc.userData.high * 7,
    camera.position.z - 100,
  );
  _sunDisc.lookAt(camera.position);
  _starry.position.set(camera.position.x, 0, camera.position.z);
  for (const act of _turning) act(t);
  if (calm()) return;
  _ripples.offset.set(t * 0.012, Math.sin(t * 0.3) * 0.03);
  for (const m of _mists) m.position.x = m.userData.x + Math.sin(t * m.userData.speed + m.userData.i) * 1.6;
}
