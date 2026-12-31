import { DIAL, EFFECTS, LIKES, STATUSES } from './battle.js';
import { MINDS } from './minds.js';
// Packs: the base game and what others add to it. A pack is one JSON file, and only ever data. It is read with
// JSON.parse, checked field by field, and used whole or not at all. Problems are data too, { path, key, gaps, hint },
// so the game can say them in the player's language.
// What an area's buildings, trees and hills look like.
export const STYLES = ['village', 'terrace', 'town', 'brick', 'city', 'market', 'dial'];
export const FORMAT = 1;
export const KINDS = ['creatures', 'moves', 'traits', 'gifts', 'people', 'rivals', 'areas', 'quests', 'phases'];
export const LIMITS = { bytes: 1048576, depth: 12, text: 600, creatures: 200, items: 400, parts: 64, side: 64 };
export const PLANS = ['blob', 'quadruped', 'biped', 'bird', 'serpent', 'fish', 'insect', 'floater'];
export const PARTS = {
  ears: ['long', 'round', 'point', 'reed', 'leaf', 'tuft'],
  eyes: ['bright', 'sleepy', 'keen', 'round', 'glow', 'dot'],
  snout: ['beak', 'muzzle', 'button', 'long', 'bill', 'fangs'],
  tail: ['fan', 'curl', 'puff', 'leaf', 'wisp', 'stub', 'arms'],
  wings: ['feather', 'square', 'leaf', 'shawl', 'fin', 'small'],
  shell: ['bowl', 'fountain', 'pillar', 'orchard', 'pot', 'kiln'],
  top: ['hood', 'cone', 'chimney', 'roofs', 'flame', 'crest', 'parasol', 'horns', 'leaves'],
  fin: ['dial', 'grand', 'sail', 'spikes', 'mane', 'reeds'],
  throat: ['bell', 'peal', 'ruff', 'scarf', 'lantern', 'gem'],
  mark: ['cheeks', 'belly', 'socks', 'mask', 'star', 'drops'],
};

export const PATTERNS = ['none', 'rings', 'spots', 'cracks', 'stripes', 'checks', 'petals', 'stars'];
export const IDLES = ['breathe', 'sway', 'hop', 'float', 'shiver'];
export const SHOWS = ['drops', 'petals', 'rays', 'embers', 'rings', 'stars'];
export const HAIR = ['short', 'long', 'bun', 'curls', 'cap', 'scarf'];
export const EXTRAS = ['none', 'satchel', 'net', 'apron', 'tools', 'hat'];
// What a square of a map can be. The first list can be walked on.
export const OPEN = ['grass', 'path', 'flowers', 'reeds', 'bridge', 'sand', 'camp'];
export const SHUT = [
  'water',
  'trees',
  'rock',
  'fence',
  'house',
  'mill',
  'barley',
  'sign',
  'clock',
  'lamp',
  'hill',
  'wall',
  'kiln',
  'pot',
  'stall',
  'well',
];

// The checksum that team codes and packs share.
export function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ~crc >>> 0;
}

// The known word nearest to one that isn't known, if any is near.
export function nearest(word, known) {
  const plain = w => (word.includes(':') ? w : w.split(':').at(-1));
  let best = null;
  let least = Math.max(2, Math.floor(word.length / 3)) + 1;
  for (const one of known) {
    const b = plain(one);
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= word.length; i++) {
      let corner = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const up = row[j];
        row[j] = Math.min(up + 1, row[j - 1] + 1, corner + (word[i - 1] === b[j - 1] ? 0 : 1));
        corner = up;
      }
    }
    if (row[b.length] < least) {
      least = row[b.length];
      best = one;
    }
  }
  return best;
}

const NUMBERS = /^(\d+)\.(\d+)\.(\d+)$/;
const versionOf = text => text.split('.').map(Number);
const RANGE = /^(>=|<=|>|<|=)(\d+\.\d+\.\d+)$/;
export function inRange(version, range) {
  const have = versionOf(version);
  return range.split(' ').every(part => {
    const [, sign, text] = RANGE.exec(part);
    const want = versionOf(text);
    const gap = have.map((n, i) => n - want[i]).find(d => d) ?? 0;
    return { '>=': gap >= 0, '<=': gap <= 0, '>': gap > 0, '<': gap < 0, '=': gap === 0 }[sign];
  });
}

// ---- Checkers. Each takes a value, where it is, and report: where problems go and what is known.
const bad = (report, path, key, gaps = {}, hint = null) => {
  report.errors.push({ path, key, gaps, hint });
  return false;
};

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const shown_ = v => (typeof v === 'string' ? v.slice(0, 40) : String(JSON.stringify(v)).slice(0, 40));
const number =
  (lo, hi, whole = true) =>
  (v, path, report) =>
    (typeof v === 'number' && v >= lo && v <= hi && (!whole || Number.isInteger(v))) ||
    bad(report, path, whole ? 'needWhole' : 'needNumber', { lo, hi });
const oneOf = list => (v, path, report) =>
  list.includes(v) || bad(report, path, 'notOne', { value: shown_(v) }, typeof v === 'string' ? nearest(v, list) : null);
const matches = (pattern, key) => (v, path, report) =>
  (typeof v === 'string' && pattern.test(v)) || bad(report, path, key, { value: shown_(v) });
const colour = matches(/^#[0-9a-f]{6}$/i, 'needColour');
const flag = matches(/^!?[a-z0-9_]+:[a-z0-9_]+$/, 'badId');
const semver = matches(NUMBERS, 'needVersion');
const yes = oneOf([true]);
// One flag, or several that must all hold.
const flags = (v, path, report) => (Array.isArray(v) ? list(flag, 1, 4) : flag)(v, path, report);
const line_ = (v, path, report) => {
  if (typeof v !== 'string' || !v.trim() || v.length > LIMITS.text) return bad(report, path, 'needText', { n: LIMITS.text });
  return !/https?:|www\.|[<>\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/i.test(v) || bad(report, path, 'plainText');
};

const texts = (v, path, report) => {
  if (!isObject(v)) return bad(report, path, 'needWords');
  if (!v.en) bad(report, path, 'needWords');
  for (const [lang, text] of Object.entries(v))
    if (/^[a-z]{2}$/.test(lang)) line_(text, `${path}.${lang}`, report);
    else unknown(report, `${path}.${lang}`, lang, ['en', 'pt', 'es', 'fr', 'de', 'zh']);
};

const list = (check, lo, hi) => (v, path, report) => {
  if (!Array.isArray(v) || v.length < lo || v.length > hi) return bad(report, path, 'needList', { lo, hi });
  v.forEach((one, i) => check(one, `${path}[${i}]`, report));
};

const unknown = (report, path, field, known) =>
  report.warnings.push({ path, key: 'unknownField', gaps: { field: field.slice(0, 40) }, hint: nearest(field, known) });
const shape =
  (must, may = {}, also = null) =>
  (v, path, report) => {
    if (!isObject(v)) return bad(report, path, 'needObject');
    const before = report.errors.length;
    const at = path ? `${path}.` : '';
    const all = { ...must, ...may };
    for (const field of Object.keys(must)) if (!Object.hasOwn(v, field)) bad(report, path, 'missing', { field });
    for (const field of Object.keys(v))
      if (Object.hasOwn(all, field)) all[field](v[field], at + field, report);
      else unknown(report, at + field, field, Object.keys(all));
    if (also && report.errors.length === before) also(v, path, report);
  };
// An id that belongs to this pack, and one that has to exist somewhere.
const own = (v, path, report) =>
  (typeof v === 'string' && /^[a-z0-9_]+:[a-z0-9_]+$/.test(v) && v.startsWith(`${report.pack}:`)) ||
  bad(report, path, 'notOwn', { value: shown_(v), pack: report.pack });
const TYPE_IDS = DIAL.map(type => `base:${type}`);
const ref =
  (...kinds) =>
  (v, path, report) => {
    const known = kinds.flatMap(kind => (kind === 'types' ? TYPE_IDS : [...report.content[kind].keys()]));
    return (
      known.includes(report.content.aliases.get(v) ?? v) ||
      bad(report, path, 'notFound', { value: shown_(v) }, typeof v === 'string' ? nearest(v, known) : null)
    );
  };
const ownFlag = (v, path, report) => flag(v, path, report) && own(v, path, report);
const when = (field, kinds) => (v, path, report) => {
  const one = isObject(v) && Object.hasOwn(kinds, v[field]) ? v[field] : null;
  return one
    ? shape({ [field]: oneOf([one]), ...kinds[one][0] }, kinds[one][1])(v, path, report)
    : isObject(v)
      ? oneOf(Object.keys(kinds))(v[field], `${path}.${field}`, report)
      : bad(report, path, 'needObject');
};

// How much a move may do for its Breath, and what each thing it does counts for.
export const BUDGET = [0, 20, 40, 50, 60, 72, 85];
const weigh = effect =>
  effect.do === 'status'
    ? effect.to === 'foe'
      ? 20
      : 0
    : effect.do === 'heal'
      ? effect.amount * 2
      : effect.do === 'drain'
        ? effect.amount * 0.4
        : effect.do === 'breath'
          ? (effect.to === 'foe' ? -effect.amount : effect.amount) * 8
          : effect.do === 'shield'
            ? 40
            : effect.do === 'charge'
              ? 35
              : effect.do === 'cleanse'
                ? 10
                : effect.to === 'foe'
                  ? effect.amount * 2
                  : 0;
export const weight = move =>
  (move.power ?? 0) + (move.priority ? 15 : 0) + move.effects.reduce((sum, e) => sum + Math.max(0, weigh(e)), 0);
const TO = { to: oneOf(['self', 'foe']) };
const effect = when('do', {
  status: [{ ...TO, status: oneOf(STATUSES), turns: number(1, 3) }],
  heal: [{ amount: number(1, 40) }],
  drain: [{ amount: number(1, 100) }],
  breath: [{ ...TO, amount: number(-4, 4) }],
  shield: [],
  charge: [],
  cleanse: [],
  tire: [{ ...TO, amount: number(1, 20) }],
});

const HOOKS = { enter: 45, leave: 45, low: 45, struck: 20, turn: 12 };
const look = shape(
  {
    plan: oneOf(PLANS),
    palette: list(colour, 3, 5),
    parts: list(
      when(
        'kind',
        Object.fromEntries(
          Object.entries(PARTS).map(([kind, shapes]) => [
            kind,
            [{ shape: oneOf(shapes) }, { size: number(0.3, 2, false), colour: number(0, 4) }],
          ]),
        ),
      ),
      1,
      LIMITS.parts,
    ),
  },
  {
    body: shape({}, { w: number(0.6, 1.5, false), h: number(0.6, 1.5, false), round: number(0, 1, false) }),
    pattern: shape({ kind: oneOf(PATTERNS) }, { colour: number(0, 4), amount: number(0, 1, false) }),
    idle: shape({ kind: oneOf(IDLES) }, { speed: number(0.2, 3, false) }),
  },
);
const like = when(
  'when',
  Object.fromEntries(Object.keys(LIKES).map(name => [name, [name === 'move_type' ? { type: ref('types') } : {}, { times: number(1, 5) }]])),
);
const until = when('when', {
  enter_area: [{ area: ref('areas') }],
  talked: [{ person: ref('people') }],
  recruited: [{ creature: ref('creatures') }],
  recruited_any: [{ count: number(1, 30) }],
  won: [{ rival: ref('rivals') }],
  flag: [{ flag }],
  level: [{ level: number(1, 30) }],
  finished: [{ quest: ref('quests') }],
});

const VERBS = {
  say: texts,
  ask: shape({ text: texts, options: list(shape({ text: texts, set: ownFlag }), 2, 4) }),
  until,
  give: shape({ gift: ref('gifts'), count: number(1, 20) }),
  fight: ref('rivals'),
  set: ownFlag,
  rest: yes,
  goal: texts,
};

const step = (v, path, report) => {
  const verb = isObject(v) ? Object.keys(VERBS).find(name => Object.hasOwn(v, name)) : null;
  return verb
    ? shape({ [verb]: VERBS[verb] }, { if: flags, by: ref('people') })(v, path, report)
    : bad(report, path, 'needStep', { list: Object.keys(VERBS).join(', ') });
};

const GROUND = { grass: colour, path: colour, water: colour, leaf: colour, flower: colour, hill: colour, crop: colour };
const id = own;
const num = number(1, 999);
const level = number(1, 30);
const sky = list(colour, 2, 3);
const mist = number(0, 1, false);
const sunlight = shape(
  {},
  {
    sun: colour,
    strong: number(0, 2, false),
    high: number(0, 1, false),
    side: number(-1, 1, false),
    air: colour,
    soft: number(0, 2, false),
    glow: number(0, 1, false),
    night: yes,
  },
);
const stats = shape(Object.fromEntries(['hp', 'might', 'guard', 'speed'].map(name => [name, number(30, 110)])));

export const CHECKS = {
  creatures: shape(
    {
      id,
      num,
      name: texts,
      about: texts,
      types: list(ref('types'), 1, 2),
      stats,
      moves: list(
        (v, path, report) => {
          if (!Array.isArray(v) || v.length !== 2) return bad(report, path, 'needPair');
          level(v[0], `${path}[0]`, report);
          ref('moves')(v[1], `${path}[1]`, report);
        },
        1,
        30,
      ),
      likes: list(like, 1, 3),
      look,
    },
    { trait: ref('traits'), gift: ref('gifts'), grows: shape({ to: ref('creatures'), level: number(2, 30) }) },
    (v, path, report) => {
      const total = Object.values(v.stats).reduce((a, b) => a + b, 0);
      const max = v.grows ? 230 : 280;
      if (total > max) bad(report, `${path}.stats`, 'tooStrong', { n: total, max });
      if (!v.moves.some(([at]) => at === 1)) bad(report, `${path}.moves`, 'needFirst');
      if (v.grows?.to === v.id) bad(report, `${path}.grows.to`, 'circle', { value: v.id });
    },
  ),
  moves: shape(
    { id, num, name: texts, type: ref('types'), breath: number(1, 6), effects: list(effect, 0, 3) },
    { power: number(10, 85), priority: number(0, 1), show: shape({ kind: oneOf(SHOWS) }, { colour }) },
    (v, path, report) => {
      const n = Math.round(weight(v));
      if (n > BUDGET[v.breath]) bad(report, path, 'overBudget', { n, max: BUDGET[v.breath], breath: v.breath });
    },
  ),
  traits: shape(
    { id, num, name: texts, about: texts },
    { hook: oneOf(Object.keys(HOOKS)), effects: list(effect, 1, 2), immune: list(oneOf(STATUSES), 1, 2) },
    (v, path, report) => {
      if (!v.hook !== !v.effects) return bad(report, path, 'missing', { field: v.hook ? 'effects' : 'hook' });
      if (v.hook) {
        const n = Math.round(weight(v));
        if (n > HOOKS[v.hook]) bad(report, path, 'overBudget', { n, max: HOOKS[v.hook], breath: 0 });
      }
    },
  ),
  gifts: shape({ id, name: texts, about: texts }),
  people: shape({
    id,
    name: texts,
    look: shape({ skin: colour, hair: colour, style: oneOf(HAIR), coat: colour, legs: colour }, { extra: oneOf(EXTRAS) }),
    lines: list(shape({ say: texts }, { if: flags }), 1, 12),
  }),
  rivals: shape(
    { id, person: ref('people'), team: list(shape({ creature: ref('creatures'), level }), 1, 4) },
    { mind: oneOf(MINDS), habits: list(oneOf(['restless', 'careful', 'trickster']), 0, 3) },
  ),
  areas: shape(
    {
      id,
      name: texts,
      sky,
      map: list(
        (v, path, report) =>
          (typeof v === 'string' && v.length > 0 && v.length <= LIMITS.side) || bad(report, path, 'mapSize', { n: LIMITS.side }),
        3,
        LIMITS.side,
      ),
      legend: (v, path, report) => {
        if (!isObject(v)) return bad(report, path, 'needObject');
        for (const [char, thing] of Object.entries(v))
          (String(thing).includes(':') ? ref('creatures', 'people', 'gifts') : oneOf([...OPEN, ...SHUT]))(thing, `${path}.${char}`, report);
      },
      level: list(level, 2, 2),
    },
    {
      ground: shape({}, GROUND),
      mist,
      style: oneOf(STYLES),
      light: sunlight,
      link: shape({ from: ref('areas'), side: oneOf(['north', 'south', 'east', 'west']) }, { after: ref('quests') }),
      signs: list(texts, 0, 12),
      clock: texts,
      changes: list(shape({ if: flags }, { sky, ground: shape({}, GROUND), mist, light: sunlight, clock: texts, going: yes }), 0, 6),
      only: (v, path, report) => {
        if (!isObject(v)) return bad(report, path, 'needObject');
        for (const [char, one] of Object.entries(v)) flags(one, `${path}.${char}`, report);
      },
    },
    mapWorks,
  ),
  quests: shape({ id, name: texts, start: until, steps: list(step, 1, 80) }),
  phases: shape({ id, name: texts, areas: list(ref('areas'), 1, 12), quests: list(ref('quests'), 0, 24) }, { after: ref('phases') }),
};

// A map must be a rectangle of known signs, with a camp from which everything in it can be reached.
export const isOpen = thing => !SHUT.includes(thing);
function mapWorks({ map, legend }, path, report) {
  const wide = map[0].length;
  const before = report.errors.length;
  let camp = null;
  map.forEach((row, y) => {
    if (row.length !== wide) bad(report, `${path}.map[${y}]`, 'mapSize', { n: LIMITS.side });
    [...row].forEach((char, x) => {
      if (!Object.hasOwn(legend, char)) bad(report, `${path}.map[${y}]`, 'mapSign', { value: char, column: x + 1 });
      else if (legend[char] === 'camp') camp ??= [x, y];
    });
  });
  if (!camp) return bad(report, `${path}.map`, 'noCamp');
  if (report.errors.length > before) return;
  const seen = new Set();
  const walk = [camp];
  for (const [x, y] of walk)
    for (const [i, j] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ])
      if (map[j]?.[i] && !seen.has(`${i},${j}`)) {
        seen.add(`${i},${j}`);
        if (isOpen(legend[map[j][i]])) walk.push([i, j]);
      }
  map.forEach((row, y) =>
    [...row].forEach((char, x) => {
      if (legend[char].includes(':') && !seen.has(`${x},${y}`))
        bad(report, `${path}.map[${y}]`, 'cutOff', { value: legend[char], column: x + 1 });
    }),
  );
}

const MANIFEST = shape(
  {
    format: number(1, 99),
    id: matches(/^[a-z][a-z0-9_]{1,23}$/, 'badId'),
    version: semver,
    name: texts,
    authors: list(line_, 1, 12),
    license: line_,
  },
  {
    about: texts,
    requires: isRanges,
    optional: isRanges,
    aliases: isObjectOf,
    patches: list(
      shape({ target: line_, op: oneOf(['set', 'add', 'multiply', 'append', 'remove']), path: line_ }, { value: () => {} }),
      0,
      200,
    ),
    ...Object.fromEntries(KINDS.map(kind => [kind, list(isObjectOf, 0, kind === 'creatures' ? LIMITS.creatures : LIMITS.items)])),
  },
);
function isObjectOf(v, path, report) {
  return isObject(v) || bad(report, path, 'needObject');
}

function isRanges(v, path, report) {
  if (isObjectOf(v, path, report))
    for (const [name, range] of Object.entries(v))
      if (typeof range !== 'string' || !range.split(' ').every(part => RANGE.test(part)))
        bad(report, `${path}.${name}`, 'needRange', { value: shown_(range) });
}

// ---- Reading one file.
export function readPack(text) {
  const report = { errors: [], warnings: [] };
  const stop = (key, gaps, path = '') => {
    bad(report, path, key, gaps);
    return { ...report, pack: null, hash: 0 };
  };
  if (text.length > LIMITS.bytes) return stop('tooBig', { n: 1 });
  let pack;
  try {
    pack = JSON.parse(text);
  } catch (error) {
    const at = Number(/position (\d+)/.exec(error.message)?.[1] ?? text.length);
    const above = text.slice(0, at).split('\n');
    return stop('notJson', { line: above.length, column: above.at(-1).length + 1 });
  }
  if (!isObject(pack)) return stop('needObject');
  for (const stack = [[pack, '', 1]]; stack.length;) {
    const [value, path, depth] = stack.pop();
    if (depth > LIMITS.depth) return stop('tooDeep', { n: LIMITS.depth }, path);
    for (const [key, inner] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) return stop('badKey', { value: key }, path);
      if (typeof inner === 'object' && inner !== null)
        stack.push([inner, Array.isArray(value) ? `${path}[${key}]` : path ? `${path}.${key}` : key, depth + 1]);
    }
  }
  if (Number.isInteger(pack.format) && pack.format > FORMAT) return stop('newFormat', { n: pack.format }, 'format');
  MANIFEST(pack, '', report);
  return { ...report, pack, hash: report.errors.length ? 0 : battleHash(pack) };
}

// Two copies of a pack fight alike when this is the same: words and looks don't count.
const some = (kind, fields) => (kind ?? []).map(item => fields.map(field => item[field] ?? null));
function battleHash(pack) {
  return crc32(
    new TextEncoder().encode(
      JSON.stringify([
        some(pack.creatures, ['id', 'num', 'types', 'stats', 'trait', 'moves', 'grows']),
        some(pack.moves, ['id', 'num', 'type', 'power', 'breath', 'priority', 'effects']),
        some(pack.traits, ['id', 'hook', 'effects', 'immune']),
        some(
          (pack.patches ?? []).filter(p => !LOOKS.test(p.path)),
          ['target', 'op', 'path', 'value'],
        ),
      ]),
    ),
  );
}

// ---- Putting packs together. The first text is the base game; the others follow what they need, then the
// player's order. off: ids the player switched off.
export const emptyContent = () => ({
  ...Object.fromEntries(KINDS.map(kind => [kind, new Map()])),
  aliases: new Map(),
  changes: new Map(),
  touched: new Map(),
});

const fork = content => Object.fromEntries(Object.entries(content).map(([kind, map]) => [kind, new Map(map)]));
// Stryker disable ArrayDeclaration: switching off a pack nobody has changes nothing
export function loadPacks(sources, off = []) {
  // Stryker restore ArrayDeclaration
  const packs = sources.map(text => {
    const { pack, errors, warnings, hash } = readPack(text);
    const id = typeof pack?.id === 'string' ? pack.id : '';
    return {
      id,
      pack,
      hash,
      version: pack?.version ?? '',
      name: isObject(pack?.name) ? pack.name : {},
      errors,
      warnings,
      state: errors.length ? 'broken' : off.includes(id) ? 'off' : 'waiting',
      affects: affectsOf(pack ?? {}),
    };
  });
  let content = emptyContent();
  const clashes = [];
  const order = [];
  const broken = (p, ...why) => {
    bad(p, ...why);
    p.state = 'broken';
  };
  packs.forEach((p, i) => {
    if (p.state === 'waiting' && packs.findIndex(q => q.id === p.id) < i) broken(p, 'id', 'twice', { value: p.id });
  });
  for (let moved = true; moved;) {
    moved = false;
    for (const pack of packs) {
      if (pack.state !== 'waiting') continue;
      const needs = Object.entries(pack.pack.requires ?? {});
      const hopes = Object.keys(pack.pack.optional ?? {});
      const lacking = needs.find(([id, range]) => {
        const q = packs.find(q => q.id === id && (q.state === 'waiting' || q.state === 'on'));
        return !q || !inRange(q.version, range);
      });
      if (lacking) {
        broken(pack, `requires.${lacking[0]}`, 'needsPack', { value: lacking[0], range: lacking[1] });
        moved = true;
        break;
      }
      if ([...needs.map(([id]) => id), ...hopes].some(id => packs.some(q => q.id === id && q.state === 'waiting' && q !== pack))) continue;
      const made = addPack(content, pack, clashes);
      moved = true;
      if (made) {
        content = made;
        pack.state = 'on';
        order.push(pack.id);
      } else pack.state = 'broken';
      break;
    }
  }
  for (const p of packs) if (p.state === 'waiting') broken(p, 'requires', 'circle', { value: p.id });
  return { content, packs, order, clashes };
}

function addPack(content, p, clashes) {
  const next = fork(content);
  const { pack } = p;
  const report = { pack: pack.id, content: next, errors: p.errors, warnings: p.warnings };
  const items = [];
  for (const kind of KINDS)
    (pack[kind] ?? []).forEach((item, i) => {
      const path = `${kind}[${i}]`;
      if (next[kind].has(item.id)) bad(report, `${path}.id`, 'twice', { value: shown_(item.id) });
      else {
        if (typeof item.id === 'string') next[kind].set(item.id, item);
        items.push([kind, item, path]);
      }
    });
  for (const [from, to] of Object.entries(pack.aliases ?? {}))
    if (own(from, `aliases.${from}`, report) && ref(...KINDS)(to, `aliases.${from}`, report)) next.aliases.set(from, to);
  const nums = new Set();
  for (const [kind, item, path] of items) {
    CHECKS[kind](item, path, report);
    if (item.num !== undefined) {
      if (nums.has(`${kind} ${item.num}`)) bad(report, `${path}.num`, 'twice', { value: String(item.num) });
      nums.add(`${kind} ${item.num}`);
    }
  }
  const met = [];
  (pack.patches ?? []).forEach((patch, i) => change(next, patch, `patches[${i}]`, report, met));
  if (report.errors.length) return null;
  clashes.push(...met);
  return next;
}

const LOOKS = /^(look|show|about)/;
const PATCHABLE = {
  creatures: [
    'stats.hp',
    'stats.might',
    'stats.guard',
    'stats.speed',
    'likes',
    'gift',
    'moves',
    'about',
    'look.palette',
    'look.parts',
    'look.body',
    'look.pattern',
    'look.idle',
  ],
  moves: ['power', 'breath', 'effects', 'show'],
  traits: ['about'],
  gifts: ['about'],
  people: ['lines'],
  rivals: ['mind', 'habits', 'team'],
  areas: ['signs', 'level', 'sky', 'mist', 'ground', 'changes', 'style', 'light'],
  quests: ['name'],
  phases: ['areas', 'quests'],
};

function change(next, { target, op, path: field, value }, path, report, met) {
  const kind = KINDS.find(name => next[name].has(next.aliases.get(target) ?? target));
  const key = next.aliases.get(target) ?? target;
  if (!kind)
    return bad(
      report,
      `${path}.target`,
      'notFound',
      { value: shown_(target) },
      nearest(
        target,
        KINDS.flatMap(name => [...next[name].keys()]),
      ),
    );
  if (!PATCHABLE[kind].includes(field)) return bad(report, `${path}.path`, 'badPatch', { value: shown_(field) });
  const item = structuredClone(next[kind].get(key));
  const names = field.split('.');
  const last = names.pop();
  const holder = names.reduce((o, name) => o[name], item);
  const now = holder[last];
  const numbers = typeof now === 'number' && typeof value === 'number';
  const at = Array.isArray(now) ? now.findIndex(one => JSON.stringify(one) === JSON.stringify(value)) : -1;
  if (op === 'set') holder[last] = value;
  else if (op === 'add' && numbers) holder[last] = now + value;
  else if (op === 'multiply' && numbers) holder[last] = Math.round(now * value);
  else if (op === 'append' && (Array.isArray(now) || now === undefined)) holder[last] = [...(now ?? []), value];
  else if (op === 'remove' && at >= 0) now.splice(at, 1);
  else return bad(report, path, 'badOp', { value: op });
  const mark = `${key} ${field}`;
  const was = next.changes.get(mark);
  if (op === 'set') {
    if (was && was !== report.pack) met.push({ target: key, path: field, first: was, last: report.pack });
    next.changes.set(mark, report.pack);
  }
  if (!LOOKS.test(field)) next.touched.set(key, [...(next.touched.get(key) ?? []), report.pack]);
  next[kind].set(key, item);
  const tried = { ...report, pack: key.split(':')[0], errors: [], warnings: [] };
  CHECKS[kind](item, path, tried);
  for (const e of tried.errors) bad(report, `${path}.value`, e.key, e.gaps, e.hint);
  for (const w of tried.warnings) report.warnings.push({ ...w, path: `${path}.value` });
}

// What a pack touches, worked out here rather than believed: matches, the world, or only looks.
function affectsOf(pack) {
  const has = kind => Array.isArray(pack[kind]) && pack[kind].length > 0;
  const fields = Array.isArray(pack.patches) ? pack.patches.map(p => String(p?.path)) : [];
  if (
    ['creatures', 'moves', 'traits'].some(has) ||
    fields.some(f => /^(stats|likes|gift|moves|power|breath|effects|team|mind|habits)/.test(f))
  )
    return 'battle';
  return ['gifts', 'people', 'rivals', 'areas', 'quests', 'phases'].some(has) || fields.some(f => !LOOKS.test(f)) ? 'world' : 'looks';
}

export const find = (content, kind, id) => content[kind].get(content.aliases.get(id) ?? id);
