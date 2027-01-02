// ---- The end of a chapter, and the end of the whole story, as they are seen before the page with the words.
// The clock of the region strikes, once for each chapter so far; if your choice wound it, its hands run. After the last
// chapter the camera rises over the Dial, all six hours pass over the sky, and each leaves its ring on the floor.
// ending is there from the last word of the chapter until you go on: { view, draw, spot }.
let ending = null;
const lastMoment = () => (calm() ? 2 : ending?.last ? 6 : 3.6);
const _eased = k => {
  const t = clamp(k, 0, 1);
  return t * t * (3 - 2 * t);
};

// A ring of light on the ground round a clock.
function _lightRing(x, z, tint, wide) {
  const flat = new THREE.RingGeometry(0.9, 1, 72);
  flat.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    flat,
    new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  ring.position.set(x, 0.07, z);
  ring.userData.wide = wide;
  ring.visible = false;
  scene.add(ring);
  return ring;
}

// One light between two, for a sky that runs through the hours.
const _skyOf = ({ sky, light }) => ({
  sky: sky.length === 2 ? [sky[0], blend(sky[0], sky[1], 0.6), sky[1]] : sky,
  light: { sun: '#fff1dc', air: '#fff2f4', strong: 1, soft: 1, high: 0.82, side: 0.75, night: false, ...light },
});

function _paintBetween(a, b, k) {
  const mixed = (from, to) => `#${new THREE.Color(from).lerp(new THREE.Color(to), k).getHexString()}`;
  const between = name => a.light[name] + (b.light[name] - a.light[name]) * k;
  paintSky(
    a.sky.map((hex, i) => mixed(hex, b.sky[i])),
    {
      sun: mixed(a.light.sun, b.light.sun),
      air: mixed(a.light.air, b.light.air),
      strong: between('strong'),
      soft: between('soft'),
      high: between('high'),
      side: between('side'),
      night: (k < 0.5 ? a : b).light.night,
    },
    1,
  );
}

function beginEnding({ n, last }) {
  endEnding();
  const { going } = mood(world.content, game);
  const clock = _clockHands;
  const { x, y } = clock ?? game;
  const strokes = last ? 6 : n;
  const gap = last ? 0.75 : Math.min(0.5, 2 / n);
  const tints = DIAL.map(type => HOURS[type][0]);
  const rings = Array.from({ length: strokes }, (_, i) =>
    _lightRing(x, y - 0.2, last ? tints[i] : tints[(n - 1) % 6], last ? 4.2 + i * 2.1 : 2.2 + i * 0.9),
  );
  const skies = last
    ? [...fates(game).map(one => mood(world.content, { ...game, area: one.area })), mood(world.content, game)].map(_skyOf)
    : [];
  let struck = 0;

  const strike = i => {
    sound(last ? [392, 440, 494, 587, 659, 784][i] : 330, 1.1, 'sine', last ? [392, 440, 494, 587, 659, 784][i] : 327, 0.2);
    sound(last ? 196 : 165, 1.5, 'triangle', last ? 196 : 164, 0.12);
    if (calm()) return;
    if (clock) burst(going ? 'rays' : 'rings', last ? tints[i] : '#ffe9a8', new THREE.Vector3(x, 2.1, y + 0.5), going ? 12 : 6);
    for (const { f, thing } of folk.values()) if (thing.kind !== 'gifts' && (last || (going && i === 0))) f.hop = 1;
    if (last || (going && i === 0)) me_.hop = 1;
  };

  ending = {
    last,
    rings,
    spot: { x, y: clock ? 2 : 1, z: y + 0.45 },
    view() {
      const k = calm() ? 1 : _eased(((state === 'ending' ? sinceEnd() : 99) - 0.4) / 4.4);
      return last
        ? { at: [x, 3 + k * 23, y + 7 + k * 15, x, 1.8 - k * 1.8, y - k * 0.5], off: [0, state === 'ending' ? 0 : 0.24] }
        : { at: [x + 0.8, clock ? 2.9 : 2.2, y + 5.6, x, clock ? 1.85 : 1, y] };
    },
    draw() {
      const t = state === 'ending' ? sinceEnd() : 99;
      if (calm()) struck = struck || (strike(0), strokes);
      else if (struck < strokes && t > 0.5 + struck * gap && state === 'ending') strike(struck++);
      rings.forEach((ring, i) => {
        const k = calm() ? 1 : _eased((t - 0.5 - i * gap) / 0.9);
        ring.visible = k > 0;
        ring.scale.setScalar(Math.max(0.01, ring.userData.wide * k));
        ring.material.opacity = last ? 0.85 * k : 0.7 * Math.sin(Math.min(1, k) * Math.PI * (calm() ? 0.5 : 0.85));
      });
      if (clock) {
        const run = calm() ? 1 : _eased((t - 0.4) / (0.4 + strokes * gap));
        // Wound, the hands run on; left still, they pull at their notch and fall back.
        const pull = calm() ? 0 : Math.max(0, Math.sin((t - 0.5) * 9)) * Math.exp(-Math.max(0, t - 0.5) * 1.5) * 0.14;
        clock.long.rotation.z = 0.3 - (going ? run * TAU * (last ? 6 : 1) : pull);
        clock.short.rotation.z = -2.65 - (going ? (run * TAU * (last ? 6 : 1)) / 12 : 0);
      }
      if (!last) return;
      const up = calm() ? 1 : _eased((t - 0.4) / 4.4);
      const s = calm() ? 6 : clamp((t - 0.3) / 0.85, 0, 6);
      if (s < 6) _paintBetween(skies[Math.floor(s)], skies[Math.floor(s) + 1], _eased(s % 1));
      else if (ending.sky !== 6) _paintBetween(skies[6], skies[6], 0);
      ending.sky = s;
      scene.fog.near = 20 + 14 * up; // from up here the edge of the land is lost in the haze
      scene.fog.far = 74 - 26 * up;
    },
  };
}

function endEnding() {
  for (const ring of ending?.rings ?? []) {
    scene.remove(ring);
    ring.geometry.dispose();
    ring.material.dispose();
  }
  ending = null;
  $('over').classList.remove('grand');
  $('roll').hidden = true;
}

// The last page of all: every hour, and what became of it.
function rollCall() {
  $('over').classList.add('grand');
  $('roll').hidden = !game.flags.includes('base:home');
  $('roll').replaceChildren(
    ...fates(game).map(({ area, fate }, i) =>
      make('li', {}, icon(DIAL[i], 26), make('span', {}, make('b', { textContent: nameOf('areas', area) }), say(`fate_${fate}`))),
    ),
  );
}
