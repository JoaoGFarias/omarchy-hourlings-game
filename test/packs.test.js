import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUDGET,
  CHECKS,
  EXTRAS,
  HAIR,
  IDLES,
  KINDS,
  LIMITS,
  OPEN,
  PARTS,
  PATTERNS,
  PLANS,
  SHOWS,
  SHUT,
  crc32,
  find,
  inRange,
  isOpen,
  loadPacks,
  nearest,
  readPack,
  weight,
} from '../src/packs.js';
import { base, baseText, marshText } from '../testlib/base.js';

const en = text => ({ en: text });
const BASE = JSON.parse(baseText);
const MOVE = { id: 'moss:drip', num: 1, name: en('Drip'), type: 'base:dew', power: 40, breath: 2, effects: [] };
const CREATURE = {
  id: 'moss:mossling',
  num: 1,
  name: en('Mossling'),
  about: en('Small.'),
  types: ['base:dew'],
  stats: { hp: 60, might: 50, guard: 60, speed: 60 },
  moves: [
    [1, 'moss:drip'],
    [5, 'base:lullaby'],
  ],
  likes: [{ when: 'waited' }],
  look: { plan: 'blob', palette: ['#112233', '#445566', '#778899'], parts: [{ kind: 'eyes', shape: 'round' }] },
};

const AREA = {
  id: 'moss:glade',
  name: en('Glade'),
  sky: ['#112233', '#445566'],
  level: [3, 5],
  legend: { '#': 'trees', '.': 'grass', C: 'camp', m: 'moss:mossling' },
  map: ['####', '#C.m', '####'],
};

const pack = more => ({
  format: 1,
  id: 'moss',
  version: '1.0.0',
  name: en('Moss'),
  authors: ['A'],
  license: 'CC0-1.0',
  requires: { base: '>=1.0.0 <2.0.0' },
  creatures: [CREATURE],
  moves: [MOVE],
  ...more,
});

const change = (item, path, value) => {
  const copy = structuredClone(item);
  const names = path.split('.');
  const last = names.pop();
  const holder = names.reduce((o, n) => o[n], copy);
  if (value === undefined) delete holder[last];
  else holder[last] = value;
  return copy;
};

const problems = p => {
  const r = base(p);
  const mine = r.packs[1];
  return mine.errors.map(e => [e.path, e.key, e.hint].filter(x => x !== null).join(' '));
};

const wrong = (path, value) => problems(pack({ creatures: [change(CREATURE, path, value)] }));

test('the base game is a pack, and goes through the same door without a word', () => {
  const { packs, content, order, clashes } = base();
  assert.deepEqual([packs[0].state, packs[0].errors, packs[0].warnings, packs[0].affects], ['on', [], [], 'battle']);
  assert.deepEqual(order, ['base']);
  assert.deepEqual(clashes, []);
  assert.equal(content.creatures.size, BASE.creatures.length);
  assert.equal(content.moves.size, BASE.moves.length);
  assert.equal(find(content, 'gifts', 'base:honey_crumb').name.en, 'Honey crumb');
});

test('the example pack in the repository works', () => {
  const r = base(marshText);
  assert.deepEqual(r.packs[1].errors, []);
  assert.deepEqual(r.packs[1].warnings, []);
  assert.equal(r.packs[1].state, 'on');
});

test('a good pack adds its things', () => {
  const r = base(pack({ areas: [AREA] }));
  assert.deepEqual(r.packs[1].errors, []);
  assert.equal(r.packs[1].state, 'on');
  assert.ok(r.content.creatures.has('moss:mossling'));
  assert.deepEqual(r.order, ['base', 'moss']);
});

test('the checksum is the usual CRC-32', () => assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926));
test('a word that isn’t known gets the nearest that is', () => {
  assert.equal(nearest('dewy', ['base:bloom', 'base:dew']), 'base:dew');
  assert.equal(nearest('base:dwe', ['base:bloom', 'base:dew']), 'base:dew');
  assert.equal(nearest('elephant', ['base:dew']), null);
  assert.equal(nearest('kindd', ['kind', 'kinds']), 'kind');
});

test('version ranges', () => {
  for (const [v, range, yes] of [
    ['1.2.3', '>=1.0.0 <2.0.0', true],
    ['2.0.0', '>=1.0.0 <2.0.0', false],
    ['1.2.3', '=1.2.3', true],
    ['1.2.4', '=1.2.3', false],
    ['1.10.0', '>1.9.9', true],
    ['1.0.0', '>1.0.0', false],
    ['1.0.0', '<=1.0.0', true],
    ['0.9.0', '>=1.0.0', false],
  ])
    assert.equal(inRange(v, range), yes, `${v} ${range}`);
});

test('a file that isn’t a pack says where it goes wrong', () => {
  const first = text => {
    const { errors, pack: p } = readPack(text);
    assert.equal(p, null);
    return errors[0];
  };
  assert.deepEqual(first('{\n  "a": 1,\n  oops }').gaps, { line: 3, column: 3 });
  assert.equal(first('{"a": ').key, 'notJson');
  assert.equal(first('[]').key, 'needObject');
  assert.equal(first('null').key, 'needObject');
  assert.equal(first('7').key, 'needObject');
  assert.equal(first(' '.repeat(LIMITS.bytes + 1)).key, 'tooBig');
  assert.equal(first('{"format": 2}').key, 'newFormat');
});

test('hostile files are turned away before anything is used', () => {
  const first = text => {
    const {
      errors: [e],
    } = readPack(text);
    return `${e.path} ${e.key}`;
  };
  assert.equal(first('{"look": {"__proto__": {"x": 1}}}'), 'look badKey');
  assert.equal(first('{"constructor": 1}'), ' badKey');
  assert.equal(first('{"a": [{"prototype": 1}]}'), 'a[0] badKey');
  assert.match(first('['.repeat(20) + ']'.repeat(20)), /needObject/);
  assert.match(first(`{"a": ${'['.repeat(20)}${']'.repeat(20)}}`), /tooDeep/);
  const deep = readPack(`{"a": ${'['.repeat(200000)}${']'.repeat(200000)}}`);
  assert.ok(['tooDeep', 'notJson'].includes(deep.errors[0].key));
  assert.equal({}.x, undefined);
  for (const text of ['<img src=x onerror=alert(1)>', 'see http://a.b', 'www.a.b', 'a\u202eb', 'a\u0000b'])
    assert.deepEqual(problems(pack({ about: en(text) })), ['about.en plainText']);
  for (const more of [
    { id: '../x' },
    { id: 7 },
    { name: 7 },
    { requires: [] },
    { requires: { base: 'latest' } },
    { requires: { base: 7 } },
    { creatures: 'all' },
    { creatures: [7] },
    { patches: [7] },
    { version: '1' },
    { aliases: 3 },
    { authors: [] },
    { creatures: Array(201).fill(CREATURE) },
  ]) {
    const r = base(pack(more));
    assert.equal(r.packs[1].state, 'broken', JSON.stringify(more).slice(0, 60));
    assert.equal(r.packs[0].state, 'on');
  }
});

test('all or nothing: a pack with one mistake adds nothing, and the game goes on', () => {
  const r = base(pack({ creatures: [CREATURE, change(change(CREATURE, 'id', 'moss:two'), 'num', 1)] }));
  assert.equal(r.packs[1].state, 'broken');
  assert.deepEqual(
    r.packs[1].errors.map(e => e.path),
    ['creatures[1].num'],
  );
  assert.equal(r.content.creatures.has('moss:mossling'), false);
  assert.equal(r.content.creatures.size, BASE.creatures.length);
});

test('messages name the exact place, and the word that was probably meant', () => {
  assert.deepEqual(wrong('types', ['dewy']), ['creatures[0].types[0] notFound base:dew']);
  assert.deepEqual(wrong('moves', [[1, 'moss:drop']]), ['creatures[0].moves[0][1] notFound moss:drip']);
  assert.deepEqual(wrong('look.plan', 'blub'), ['creatures[0].look.plan notOne blob']);
  assert.deepEqual(wrong('look.palette', ['red', '#112233', '#112233']), ['creatures[0].look.palette[0] needColour']);
  assert.deepEqual(wrong('likes', [{ when: 'waitted' }]), ['creatures[0].likes[0].when notOne waited']);
  assert.deepEqual(wrong('likes', [7]), ['creatures[0].likes[0] needObject']);
  assert.deepEqual(wrong('types', [7]), ['creatures[0].types[0] notFound']);
  assert.deepEqual(wrong('look.plan', 7), ['creatures[0].look.plan notOne']);
  assert.deepEqual(wrong('look.plan', { a: 1 }), ['creatures[0].look.plan notOne']);
});

test('every field is checked for what it is', () => {
  assert.deepEqual(wrong('stats.hp', 1000), ['creatures[0].stats.hp needWhole']);
  assert.deepEqual(wrong('stats.hp', 60.5), ['creatures[0].stats.hp needWhole']);
  assert.deepEqual(wrong('stats.hp', '60'), ['creatures[0].stats.hp needWhole']);
  assert.deepEqual(wrong('look.body', { w: 9 }), ['creatures[0].look.body.w needNumber']);
  assert.deepEqual(wrong('name', 'Mossling'), ['creatures[0].name needWords']);
  assert.deepEqual(wrong('name', { pt: 'Musgo' }), ['creatures[0].name needWords']);
  assert.deepEqual(wrong('about', en(' ')), ['creatures[0].about.en needText']);
  assert.deepEqual(wrong('about', en('x'.repeat(601))), ['creatures[0].about.en needText']);
  assert.deepEqual(wrong('about', en(7)), ['creatures[0].about.en needText']);
  assert.deepEqual(wrong('stats', undefined), ['creatures[0] missing']);
  assert.deepEqual(wrong('stats', 7), ['creatures[0].stats needObject']);
  assert.deepEqual(wrong('moves', 7), ['creatures[0].moves needList']);
  assert.deepEqual(wrong('moves', []), ['creatures[0].moves needList']);
  assert.deepEqual(wrong('moves', [[1]]), ['creatures[0].moves[0] needPair']);
  assert.deepEqual(wrong('moves', [7]), ['creatures[0].moves[0] needPair']);
  assert.deepEqual(wrong('moves', [[2, 'moss:drip']]), ['creatures[0].moves needFirst']);
  assert.deepEqual(wrong('id', 'base:mossling'), ['creatures[0].id notOwn']);
  assert.deepEqual(wrong('id', undefined), ['creatures[0] missing']);
  assert.deepEqual(wrong('id', 'Moss'), ['creatures[0].id notOwn']);
});

test('nobody is stronger than the rest', () => {
  assert.deepEqual(wrong('stats', { hp: 100, might: 100, guard: 100, speed: 100 }), ['creatures[0].stats tooStrong']);
  const grows = { to: 'base:fontlever', level: 10 };
  assert.deepEqual(problems(pack({ creatures: [{ ...CREATURE, grows, stats: { hp: 60, might: 60, guard: 60, speed: 60 } }] })), [
    'creatures[0].stats tooStrong',
  ]);
  assert.deepEqual(problems(pack({ creatures: [{ ...CREATURE, grows }] })), []);
  assert.deepEqual(problems(pack({ creatures: [{ ...CREATURE, grows: { to: 'moss:mossling', level: 10 } }] })), [
    'creatures[0].grows.to circle',
  ]);
  const move = more => problems(pack({ moves: [{ ...MOVE, ...more }] }));
  assert.deepEqual(move({ power: 60 }), ['moves[0] overBudget']);
  assert.deepEqual(move({ power: 60, breath: 4 }), []);
  assert.deepEqual(move({ priority: 1 }), ['moves[0] overBudget']);
  assert.deepEqual(move({ effects: [{ do: 'fly' }] }), ['moves[0].effects[0].do notOne']);
  for (const m of BASE.moves) assert.ok(weight(m) <= BUDGET[m.breath], m.id);
  const cost = effect => weight({ effects: [effect] });
  assert.deepEqual(
    [
      { do: 'status', to: 'self' },
      { do: 'breath', to: 'foe', amount: -2 },
      { do: 'breath', to: 'foe', amount: 2 },
      { do: 'tire', to: 'foe', amount: 10 },
      { do: 'tire', to: 'self', amount: 10 },
      { do: 'cleanse' },
    ].map(cost),
    [0, 16, 0, 20, 0, 10],
  );
});

test('traits: a moment needs an effect, and within reason', () => {
  const trait = more => problems(pack({ traits: [{ id: 'moss:t', num: 1, name: en('T'), about: en('T'), ...more }] }));
  const heal = n => [{ do: 'heal', amount: n }];
  assert.deepEqual(trait({ hook: 'turn' }), ['traits[0] missing']);
  assert.deepEqual(trait({ effects: heal(3) }), ['traits[0] missing']);
  assert.deepEqual(trait({ hook: 'turn', effects: heal(20) }), ['traits[0] overBudget']);
  assert.deepEqual(trait({ hook: 'turn', effects: heal(3) }), []);
  assert.deepEqual(trait({ immune: ['drowsy'] }), []);
});

test('a field nobody knows is a warning, with a guess', () => {
  const r = base(pack({ creatures: [{ ...CREATURE, tipes: 1 }], colour: 1, about: { en: 'x', klingon: 'y' } }));
  assert.equal(r.packs[1].state, 'on');
  assert.deepEqual(
    r.packs[1].warnings.map(w => [w.path, w.hint]),
    [
      ['colour', null],
      ['about.klingon', null],
      ['creatures[0].tipes', 'types'],
    ],
  );
});

test('maps: a rectangle, known signs, a camp, and nothing out of reach', () => {
  const area = (path, value) => problems(pack({ areas: [change(AREA, path, value)] }));
  assert.deepEqual(area('map', ['####', '#C.', '####']), ['areas[0].map[1] mapSize']);
  assert.deepEqual(area('map', ['####', '#Cm?', '####']), ['areas[0].map[1] mapSign']);
  assert.deepEqual(area('map', ['####', '#..m', '####']), ['areas[0].map noCamp']);
  assert.deepEqual(area('map', ['####', 'C.#m', '####']), ['areas[0].map[1] cutOff']);
  assert.deepEqual(area('map', ['####', '#C.m', 7]), ['areas[0].map[2] mapSize']);
  assert.deepEqual(area('map', ['####', '#C.m', 'C###']), []);
  assert.deepEqual(area('legend', 7), ['areas[0].legend needObject']);
  assert.deepEqual(area('legend.m', 'moss:moslin'), ['areas[0].legend.m notFound moss:mossling']);
});

test('quests: a step has one verb, and flags are your own', () => {
  const quest = step =>
    problems(pack({ quests: [{ id: 'moss:q', name: en('Q'), start: { when: 'flag', flag: 'base:dawn_wound' }, steps: [step] }] }));
  assert.deepEqual(quest({ say: en('Hi'), by: 'base:juno', if: '!base:dawn_wound' }), []);
  assert.deepEqual(quest({ sing: 1 }), ['quests[0].steps[0] needStep']);
  assert.deepEqual(quest(7), ['quests[0].steps[0] needStep']);
  assert.deepEqual(quest({ set: 'base:x' }), ['quests[0].steps[0].set notOwn']);
  assert.deepEqual(quest({ set: 'X' }), ['quests[0].steps[0].set badId']);
  assert.deepEqual(quest({ set: 'moss:x' }), []);
  assert.deepEqual(quest({ rest: false }), ['quests[0].steps[0].rest notOne']);
  assert.deepEqual(quest({ until: { when: 'won', rival: 'base:corin_dwn' } }), ['quests[0].steps[0].until.rival notFound base:corin_dawn']);
});

const other = (id, more) => ({ format: 1, id, version: '1.0.0', name: en(id), authors: ['A'], license: 'CC0-1.0', ...more });
test('packs wait for what they need, whatever order they come in', () => {
  const late = other('late', { requires: { moss: '>=1.0.0' }, creatures: [{ ...CREATURE, id: 'late:one' }] });
  const r = base(late, pack({}));
  assert.deepEqual(r.order, ['base', 'moss', 'late']);
  assert.ok(r.packs.every(p => p.state === 'on'));
  assert.deepEqual(base(other('hopes', { optional: { moss: '>=1.0.0', nobody: '>=1.0.0' } }), pack({})).order, ['base', 'moss', 'hopes']);
  const alone = base(late).packs[1];
  assert.equal(alone.state, 'broken');
  assert.deepEqual(alone.errors[0].gaps, { value: 'moss', range: '>=1.0.0' });
  assert.equal(base(late, pack({ version: '0.1.0' })).packs[1].errors[0].key, 'needsPack');
  assert.equal(base(late, pack({ creatures: [7] })).packs[1].errors[0].key, 'needsPack');
  const ring = base(other('aa', { requires: { bb: '>=1.0.0' } }), other('bb', { requires: { aa: '>=1.0.0' } }));
  assert.deepEqual(
    ring.packs.slice(1).map(p => p.errors[0].key),
    ['circle', 'circle'],
  );
  assert.equal(base(other('me', { requires: { me: '=1.0.0' } })).packs[1].state, 'on');
});

test('packs can be switched off, and what needs them stops too', () => {
  const late = JSON.stringify(other('late', { requires: { moss: '>=1.0.0' } }));
  const r = loadPacks([baseText, JSON.stringify(pack({})), late], ['moss']);
  assert.deepEqual(
    r.packs.map(p => p.state),
    ['on', 'off', 'broken'],
  );
  assert.equal(r.content.creatures.size, BASE.creatures.length);
});

test('the same pack twice counts once', () => {
  const r = base(pack({}), pack({}));
  assert.deepEqual(
    r.packs.map(p => p.state),
    ['on', 'on', 'broken'],
  );
  assert.equal(r.packs[2].errors[0].key, 'twice');
});

test('two things with one id is a mistake', () =>
  assert.deepEqual(problems(pack({ moves: [MOVE, { ...MOVE, num: 2 }] })), ['moves[1].id twice']));
test('a file that is no pack at all is listed as broken', () => {
  const r = base('nonsense');
  assert.deepEqual([r.packs[1].id, r.packs[1].state, r.packs[1].name, r.packs[1].version], ['', 'broken', {}, '']);
});

const patch = (op, path, value, target = 'base:brindew') =>
  other('tweak', { patches: [{ target, op, path, ...(value === undefined ? {} : { value }) }] });
const brindew = r => r.content.creatures.get('base:brindew');
test('patches: set, add, multiply, append and remove', () => {
  const was = brindew(base());
  assert.equal(brindew(base(patch('set', 'stats.speed', 40))).stats.speed, 40);
  assert.equal(brindew(base(patch('add', 'stats.hp', -5))).stats.hp, was.stats.hp - 5);
  assert.equal(brindew(base(patch('multiply', 'stats.hp', 0.9))).stats.hp, Math.round(was.stats.hp * 0.9));
  assert.deepEqual(brindew(base(patch('append', 'moves', [2, 'base:bask']))).moves.at(-1), [2, 'base:bask']);
  assert.equal(brindew(base(patch('remove', 'moves', [1, 'base:morning_sip']))).moves.length, was.moves.length - 1);
  assert.deepEqual(brindew(base(patch('set', 'look.palette', ['#000000', '#111111', '#222222']))).look.palette[0], '#000000');
  assert.equal(base(patch('append', 'signs', en('East'), 'base:dawn_valley')).content.areas.get('base:dawn_valley').signs.length, 2);
  const bare = other('bare', {
    creatures: [],
    areas: [{ ...AREA, id: 'bare:glade', legend: { '#': 'trees', '.': 'grass', C: 'camp', m: 'grass' } }],
    patches: [{ target: 'bare:glade', op: 'append', path: 'signs', value: en('Hi') }],
  });
  assert.deepEqual(base(bare).content.areas.get('bare:glade').signs, [en('Hi')]);
  assert.deepEqual(brindew(base()), was, 'the base game itself is untouched');
});

test('patches that can’t be are refused, with the reason', () => {
  for (const [p, key, hint] of [
    [patch('set', 'stats.hp', 40, 'base:brindw'), 'notFound', 'base:brindew'],
    [patch('set', 'id', 'x'), 'badPatch'],
    [patch('set', 'types', []), 'badPatch'],
    [patch('add', 'gift', 1), 'badOp'],
    [patch('multiply', 'stats.hp', 'x'), 'badOp'],
    [patch('append', 'gift', 1), 'badOp'],
    [patch('remove', 'moves', [9, 'x']), 'badOp'],
    [patch('set', 'stats.hp', 500), 'needWhole'],
    [patch('add', 'stats.hp', 40), 'tooStrong'],
    [patch('set', 'stats.hp'), 'needWhole'],
  ]) {
    const r = base(p);
    assert.equal(r.packs[1].state, 'broken');
    assert.equal(r.packs[1].errors[0].key, key);
    if (hint) assert.equal(r.packs[1].errors[0].hint, hint);
  }
  assert.equal(base(patch('fold', 'gift', 1)).packs[1].errors[0].key, 'notOne');
});

test('two packs that set one thing: the later wins, and it is said', () => {
  const a = { ...patch('set', 'stats.hp', 50), id: 'aa' };
  const b = { ...patch('set', 'stats.hp', 55), id: 'bb' };
  const c = { ...patch('add', 'stats.hp', 1), id: 'cc' };
  const r = base(a, b, c);
  assert.equal(brindew(r).stats.hp, 56);
  assert.deepEqual(r.clashes, [{ target: 'base:brindew', path: 'stats.hp', first: 'aa', last: 'bb' }]);
  assert.deepEqual(r.content.touched.get('base:brindew'), ['aa', 'bb', 'cc']);
  const twice = patch('set', 'stats.hp', 50);
  twice.patches.push(twice.patches[0]);
  assert.deepEqual(base(twice).clashes, [], 'a pack can’t clash with itself');
});

test('old names lead to new ones, for your own things only', () => {
  const lit = { sun: '#112233', strong: 2, high: 0, side: -1, air: '#112233', soft: 0.5, glow: 1, night: true };
  const dressed = base(
    pack({
      areas: [AREA],
      patches: [
        { target: 'moss:glade', op: 'set', path: 'style', value: 'town' },
        { target: 'moss:glade', op: 'set', path: 'light', value: lit },
      ],
    }),
  );
  const glade = find(dressed.content, 'areas', 'moss:glade');
  assert.deepEqual([glade.style, glade.light], ['town', lit]);
  const r = base(
    pack({ aliases: { 'moss:old': 'moss:mossling' }, patches: [{ target: 'moss:old', op: 'set', path: 'stats.hp', value: 55 }] }),
  );
  assert.equal(find(r.content, 'creatures', 'moss:old').stats.hp, 55);
  assert.deepEqual(problems(pack({ aliases: { 'base:old': 'moss:mossling' } })), ['aliases.base:old notOwn']);
  assert.deepEqual(problems(pack({ aliases: { 'moss:old': 'moss:mosling' } })), ['aliases.moss:old notFound moss:mossling']);
});

test('what a pack touches is worked out, not believed', () => {
  const affects = p => base(p).packs[1].affects;
  assert.equal(affects(pack({})), 'battle');
  assert.equal(affects(patch('set', 'stats.hp', 50)), 'battle');
  assert.equal(affects(patch('set', 'look.palette', [])), 'looks');
  assert.equal(affects(patch('append', 'signs', en('x'), 'base:dawn_valley')), 'world');
  assert.equal(affects(other('tiny', { gifts: [{ id: 'tiny:g', name: en('g'), about: en('g') }] })), 'world');
  assert.equal(affects(other('odd', { patches: [null] })), 'world');
  assert.equal(affects(other('none', {})), 'looks');
});

test('the fingerprint follows what matters in a match, not words or colours', () => {
  const hash = p => base(p).packs[1].hash;
  assert.equal(hash(pack({})), hash(pack({ creatures: [{ ...CREATURE, name: en('Other') }] })));
  assert.notEqual(hash(pack({})), hash(pack({ creatures: [change(CREATURE, 'stats.hp', 61)] })));
  assert.notEqual(hash(patch('set', 'stats.hp', 50)), hash(patch('set', 'stats.hp', 51)));
  assert.equal(
    hash(patch('set', 'look.palette', ['#000000', '#111111', '#222222'])),
    hash(patch('set', 'look.palette', ['#000001', '#111111', '#222222'])),
  );
});

test('every kind has a checker', () => assert.deepEqual(Object.keys(CHECKS).sort(), [...KINDS].sort()));

// ---- Exactly what is allowed, and exactly what is said
const said = p => base(p).packs[1].errors;
const saidOf = (path, value) => said(pack({ creatures: [change(CREATURE, path, value)] }));
const quest_ = more =>
  pack({ quests: [{ id: 'moss:q', name: en('Q'), start: { when: 'flag', flag: 'moss:x' }, steps: [{ rest: true }], ...more }] });
const PERSON = {
  id: 'moss:ann',
  name: en('Ann'),
  look: { skin: '#aabbcc', hair: '#aabbcc', style: 'bun', coat: '#aabbcc', legs: '#aabbcc' },
  lines: [{ say: en('Hi') }],
};

const RIVAL = { id: 'moss:r', person: 'base:juno', team: [{ creature: 'moss:mossling', level: 5 }] };
test('the words a pack may use', () => {
  assert.deepEqual(
    [PLANS, PATTERNS, IDLES, SHOWS, HAIR, EXTRAS, OPEN, SHUT],
    [
      ['blob', 'quadruped', 'biped', 'bird', 'serpent', 'fish', 'insect', 'floater'],
      ['none', 'rings', 'spots', 'cracks', 'stripes', 'checks', 'petals', 'stars'],
      ['breathe', 'sway', 'hop', 'float', 'shiver'],
      ['drops', 'petals', 'rays', 'embers', 'rings', 'stars'],
      ['short', 'long', 'bun', 'curls', 'cap', 'scarf'],
      ['none', 'satchel', 'net', 'apron', 'tools', 'hat'],
      ['grass', 'path', 'flowers', 'reeds', 'bridge', 'sand', 'camp'],
      [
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
      ],
    ],
  );
  assert.deepEqual(PARTS, {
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
  });
  for (const thing of OPEN) assert.ok(isOpen(thing));
  for (const thing of SHUT) assert.ok(!isOpen(thing));
  assert.ok(isOpen('base:juno'));
  for (const [kind, shapes] of Object.entries(PARTS))
    for (const shape of shapes) assert.deepEqual(saidOf('look.parts', [{ kind, shape, size: 1, colour: 2 }]), []);
});

test('each problem says what was found, and what would be right', () => {
  const at = 'creatures[0]';
  const one = (path, value) => {
    const [e, ...more] = saidOf(path, value);
    assert.deepEqual(more, []);
    return [e.path.replace(`${at}.`, ''), e.key, e.gaps, e.hint];
  };
  const long = 'x'.repeat(50);
  assert.deepEqual(one('stats.hp', 29), ['stats.hp', 'needWhole', { lo: 30, hi: 110 }, null]);
  assert.deepEqual(one('look.body', { w: '1' }), ['look.body.w', 'needNumber', { lo: 0.6, hi: 1.5 }, null]);
  assert.deepEqual(one('look.body', { h: 0.5 })[1], 'needNumber');
  assert.deepEqual(one('look.plan', long), ['look.plan', 'notOne', { value: 'x'.repeat(40) }, null]);
  assert.deepEqual(one('look.plan', [long])[2], { value: `["${'x'.repeat(38)}` });
  assert.deepEqual(one('look.plan', null)[2], { value: 'null' });
  for (const wrong_ of ['#1122334', 'x#112233', 7, ['#112233']])
    assert.deepEqual(one('look.palette', [wrong_, '#112233', '#112233']).slice(0, 2), ['look.palette[0]', 'needColour'], `${wrong_}`);
  assert.deepEqual(one('look.palette', ['red', '#112233', '#AABBCC'])[2], { value: 'red' });
  assert.deepEqual(one('look.palette', Array(6).fill('#112233')), ['look.palette', 'needList', { lo: 3, hi: 5 }, null]);
  assert.deepEqual(one('about', en(' ')), ['about.en', 'needText', { n: 600 }, null]);
  assert.deepEqual(saidOf('about', en('x'.repeat(600))), []);
  assert.deepEqual(one('name', null).slice(0, 2), ['name', 'needWords']);
  assert.deepEqual(one('stats', undefined), [at, 'missing', { field: 'stats' }, null]);
  assert.deepEqual(one('id', 'base:x')[2], { value: 'base:x', pack: 'moss' });
  for (const id of ['moss:a b', 'moss:!a:b', ['moss:x']]) assert.equal(one('id', id)[1], 'notOwn', `${id}`);
  assert.deepEqual(one('types', ['base:dex']), ['types[0]', 'notFound', { value: 'base:dex' }, 'base:dew']);
  assert.deepEqual(
    one('moves', [
      [1, 'moss:drip'],
      [31, 'moss:drip'],
    ]),
    ['moves[1][0]', 'needWhole', { lo: 1, hi: 30 }, null],
  );
  assert.deepEqual(one('stats', { hp: 100, might: 100, guard: 50, speed: 50 }), ['stats', 'tooStrong', { n: 300, max: 280 }, null]);
  assert.deepEqual(saidOf('stats', { hp: 100, might: 80, guard: 50, speed: 50 }), []);
  assert.deepEqual(one('grows', { to: 'moss:mossling', level: 10 }), ['grows.to', 'circle', { value: 'moss:mossling' }, null]);
  const move = more => said(pack({ moves: [{ ...MOVE, ...more }] })).map(e => [e.path, e.key, e.gaps]);
  assert.deepEqual(move({ power: 41 }), [['moves[0]', 'overBudget', { n: 41, max: 40, breath: 2 }]]);
});

test('versions, ranges and names from start to end', () => {
  const key = more => said({ ...pack({}), ...more }).map(e => [e.path, e.key]);
  for (const version of ['x1.0.0', '1.0.0x', '1.0']) assert.deepEqual(key({ version }), [['version', 'needVersion']], version);
  for (const version of ['10.0.0', '1.0.10', '1.10.0']) assert.deepEqual(key({ version }), []);
  for (const range of ['x>=1.0.0', '>=1.0.0x', '>=1.0'])
    assert.deepEqual(
      said(pack({ requires: { base: range } })),
      [{ path: 'requires.base', key: 'needRange', gaps: { value: range }, hint: null }],
      range,
    );
  for (const range of ['<10.0.0', '<9.10.0', '<9.0.10', '>=1.0.0 <2.0.0']) assert.deepEqual(key({ requires: { base: range } }), [], range);
  assert.deepEqual(
    [
      ['1.0.0', '<=0.9.9'],
      ['1.0.0', '<1.0.0'],
      ['1.0.1', '<=1.0.0'],
      ['12.0.0', '>11.0.0'],
      ['1.0.12', '=1.0.12'],
    ].map(([v, range]) => inRange(v, range)),
    [false, false, false, true, true],
  );
  assert.deepEqual(
    said(pack({ requires: { base: '>=1.0.0 latest' } })).map(e => e.key),
    ['needRange'],
  );
  assert.deepEqual(said(pack({ aliases: 3 })), [{ path: 'aliases', key: 'needObject', gaps: {}, hint: null }]);
  const many = (kind, n) =>
    said(pack({ [kind]: Array(n).fill({}) }))
      .filter(e => e.key === 'needList')
      .map(e => [e.path, e.gaps]);
  assert.deepEqual(
    [many('creatures', 200), many('moves', 400), many('creatures', 201), many('moves', 401)],
    [[], [], [['creatures', { lo: 0, hi: 200 }]], [['moves', { lo: 0, hi: 400 }]]],
  );
  for (const id of ['x'.repeat(25), 'x', '1moss', 'moss '])
    assert.ok(
      said({ ...pack({}), id }).some(e => e.path === 'id' && e.key === 'badId'),
      id,
    );
});

test('the nearest word is near, for short words and long', () => {
  assert.equal(nearest('elephants', ['elephabcd']), 'elephabcd');
  assert.equal(nearest('elephants', ['elephbcde']), null);
  assert.equal(nearest('elephants', ['elephbc']), null);
  assert.equal(nearest('ab', ['xyb']), 'xyb');
  assert.equal(nearest('ab', ['xyz']), null);
  assert.equal(nearest('dewx', ['dew']), 'dew');
  const { warnings } = base(
    pack({ about: Object.fromEntries([['en', 'x'], ...['en', 'pt', 'es', 'fr', 'de', 'zh'].map(l => [`${l}q`, 'y'])]) }),
  ).packs[1];
  assert.deepEqual(
    warnings.map(w => w.hint),
    ['en', 'pt', 'es', 'fr', 'de', 'zh'],
  );
  assert.deepEqual(warnings[0], { path: 'about.enq', key: 'unknownField', gaps: { field: 'enq' }, hint: 'en' });
  assert.equal(base(pack({ [`c${'x'.repeat(60)}`]: 1 })).packs[1].warnings[0].gaps.field, `c${'x'.repeat(39)}`);
});

test('what everything a move does counts for', () => {
  const cost = effect => weight({ effects: [effect] });
  assert.deepEqual(
    [
      { do: 'status', to: 'foe' },
      { do: 'heal', amount: 10 },
      { do: 'drain', amount: 50 },
      { do: 'breath', to: 'self', amount: 2 },
      { do: 'shield' },
      { do: 'charge' },
    ].map(cost),
    [20, 20, 20, 16, 40, 35],
  );
  assert.equal(weight({ power: 30, priority: 1, effects: [] }), 45);
  const move = effect => said(pack({ moves: [{ ...MOVE, power: 10, breath: 6, effects: [effect] }] })).map(e => e.path);
  for (const effect of [
    { do: 'shield' },
    { do: 'charge' },
    { do: 'cleanse' },
    { do: 'tire', to: 'foe', amount: 20 },
    { do: 'drain', amount: 100 },
  ])
    assert.deepEqual(move(effect), [], effect.do);
  assert.deepEqual(move({ do: 'tire', to: 'foe', amount: 21 }), ['moves[0].effects[0].amount']);
  assert.deepEqual(move({ do: 'tire', amount: 5 }), ['moves[0].effects[0]']);
  assert.deepEqual(move({ do: 'tire', to: 'you', amount: 5 }), ['moves[0].effects[0].to']);
  const trait = more =>
    said(pack({ traits: [{ id: 'moss:t', num: 1, name: en('T'), about: en('T'), ...more }] })).map(e => [e.key, e.gaps]);
  const heal = amount => ({ effects: [{ do: 'heal', amount }] });
  assert.deepEqual(trait({ hook: 'turn' }), [['missing', { field: 'effects' }]]);
  assert.deepEqual(trait(heal(1)), [['missing', { field: 'hook' }]]);
  assert.deepEqual(trait({ hook: 'turn', ...heal(6) }), []);
  assert.deepEqual(trait({ hook: 'turn', ...heal(7) }), [['overBudget', { n: 14, max: 12, breath: 0 }]]);
});

test('quests: everything a step can wait for or do', () => {
  const until = (when, more) =>
    said(quest_({ steps: [{ until: { when, ...more } }] })).map(e => [e.path.replace('quests[0].steps[0].', ''), e.key]);
  for (const [when, good, wrong_] of [
    ['enter_area', { area: 'base:dawn_valley' }, { area: 'x' }],
    ['talked', { person: 'base:juno' }, { person: 'x' }],
    ['recruited', { creature: 'base:kilnip' }, { creature: 'x' }],
    ['recruited_any', { count: 1 }, { count: 0 }],
    ['won', { rival: 'base:corin_dawn' }, { rival: 'x' }],
    ['flag', { flag: 'base:x' }, { flag: 'x' }],
    ['level', { level: 30 }, { level: 31 }],
    ['finished', { quest: 'moss:q' }, { quest: 'x' }],
  ]) {
    assert.deepEqual(until(when, good), [], when);
    const [field] = Object.keys(good);
    assert.equal(until(when, wrong_)[0][0], `until.${field}`);
    assert.deepEqual(until(when, {}), [['until', 'missing']]);
  }
  assert.deepEqual(said(quest_({ steps: [7] })), [
    { path: 'quests[0].steps[0]', key: 'needStep', gaps: { list: 'say, ask, until, give, fight, set, rest, goal' }, hint: null },
  ]);
  for (const step of [
    { rest: true },
    { goal: en('Go') },
    { give: { gift: 'base:honey_crumb', count: 2 } },
    { fight: 'base:corin_dawn' },
    {
      ask: {
        text: en('?'),
        options: [
          { text: en('A'), set: 'moss:a' },
          { text: en('B'), set: 'moss:b' },
        ],
      },
    },
  ])
    assert.deepEqual(said(quest_({ steps: [step] })), [], JSON.stringify(step));
  for (const flag of ['x moss:a', 'moss:a b', '!moss:a b'])
    assert.equal(said(quest_({ steps: [{ rest: true, if: flag }] }))[0]?.key, 'badId', flag);
});

test('people, rivals, places and chapters', () => {
  assert.deepEqual(
    said(pack({ people: [PERSON], rivals: [{ ...RIVAL, mind: 'hard', habits: ['restless', 'careful', 'trickster'] }] })),
    [],
  );
  const area = more =>
    said(pack({ areas: [{ ...AREA, ...more }] })).map(({ path, key, gaps }) => [path.replace('areas[0].', ''), key, gaps]);
  for (const side of ['north', 'south', 'east', 'west']) assert.deepEqual(area({ link: { from: 'base:dawn_valley', side } }), []);
  assert.equal(area({ link: { from: 'base:dawn_valley', side: 'up' } })[0][1], 'notOne');
  const wide = n => ['#'.repeat(n), `C${'.'.repeat(n - 1)}`, '#'.repeat(n)];
  assert.deepEqual(area({ map: wide(64) }), []);
  assert.deepEqual(
    area({ map: wide(65) }),
    [0, 1, 2].map(i => [`map[${i}]`, 'mapSize', { n: 64 }]),
  );
  assert.deepEqual(area({ map: ['', 'C', '#'] }), [['map[0]', 'mapSize', { n: 64 }]]);
  assert.deepEqual(area({ map: ['####', '#C.m', ['#', '#', '#', '#']] }), [['map[2]', 'mapSize', { n: 64 }]]);
  assert.deepEqual(area({ map: ['####', '#C.m', '###'] }), [['map[2]', 'mapSize', { n: 64 }]]);
  assert.deepEqual(area({ map: ['####', '#C?m', '####'] }), [['map[1]', 'mapSign', { value: '?', column: 3 }]]);
  assert.deepEqual(area({ map: ['####', 'C.#m', '####'] }), [['map[1]', 'cutOff', { value: 'moss:mossling', column: 4 }]]);
  const light = { sun: '#112233', strong: 2, high: 0, side: -1, air: '#112233', soft: 0.5, glow: 1, night: true };
  assert.deepEqual(
    area({
      style: 'market',
      light,
      only: { m: ['moss:a', '!moss:b'] },
      clock: en('Late.'),
      link: { from: 'base:dawn_valley', side: 'east', after: 'base:one_notch' },
      changes: [{ if: ['moss:a'], light, clock: en('Later.'), going: true }],
    }),
    [],
  );
  assert.deepEqual(
    area({ style: 'palace', only: 'm', light: { side: 2 } })
      .map(([where, key]) => [where, key])
      .sort(),
    [
      ['light.side', 'needNumber'],
      ['only', 'needObject'],
      ['style', 'notOne'],
    ],
  );
  assert.deepEqual(area({ only: { m: 'nothing' } })[0].slice(0, 2), ['only.m', 'badId']);
  for (const style of ['village', 'terrace', 'town', 'brick', 'city', 'market', 'dial']) assert.deepEqual(area({ style }), []);
  for (const map of [
    ['#m##', '#.##', '#C##'],
    ['#C##', '#.##', '#m##'],
    ['m..C', '####', '####'],
    ['C..m', '####', '####'],
  ])
    assert.deepEqual(area({ map }), [], map.join());
  const phase = after =>
    said(pack({ areas: [AREA], phases: [{ id: 'moss:p', name: en('P'), areas: ['moss:glade'], quests: [], after }] })).map(e => [
      e.path,
      e.key,
      e.hint,
    ]);
  assert.deepEqual(phase('base:dawn'), []);
  assert.deepEqual(phase('base:dwn'), [['phases[0].after', 'notFound', 'base:dawn']]);
});

test('a file too large, too deep or too new: where and by how much', () => {
  const one = text => {
    const { errors, warnings, pack: p, hash } = readPack(text);
    assert.deepEqual([errors.length, warnings, p, hash], [1, [], null, 0]);
    const { path, key, gaps, hint } = errors[0];
    assert.equal(hint, null);
    return [path, key, gaps];
  };
  const deep = n => `{"a": ${'['.repeat(n)}${']'.repeat(n)}}`;
  const full = JSON.stringify(pack({}));
  assert.deepEqual(one(' '.repeat(LIMITS.bytes + 1)), ['', 'tooBig', { n: 1 }]);
  assert.deepEqual(readPack(full.padEnd(LIMITS.bytes)).errors, []);
  assert.deepEqual(one('7'), ['', 'needObject', {}]);
  assert.deepEqual(one('{\n  oops'), ['', 'notJson', { line: 2, column: 3 }]);
  assert.deepEqual(one('{"a": '), ['', 'notJson', { line: 1, column: 7 }]);
  assert.deepEqual(one(deep(12)), [`a${'[0]'.repeat(11)}`, 'tooDeep', { n: 12 }]);
  assert.ok(readPack(deep(11)).errors.every(e => e.key !== 'tooDeep'));
  assert.deepEqual(one('{"a": {"b": {"constructor": 1}}}'), ['a.b', 'badKey', { value: 'constructor' }]);
  assert.deepEqual(one('{"format": 2}'), ['format', 'newFormat', { n: 2 }]);
});

test('the fingerprint of a pack never changes, or team codes would stop working', () => {
  const hash = p => readPack(JSON.stringify(p)).hash;
  const trait = {
    id: 'moss:t',
    num: 1,
    name: en('T'),
    about: en('T'),
    hook: 'turn',
    effects: [{ do: 'heal', amount: 3 }],
    immune: ['drowsy'],
  };
  const full = pack({
    creatures: [{ ...CREATURE, trait: 'moss:t', grows: { to: 'moss:big', level: 9 } }],
    moves: [{ ...MOVE, priority: 1 }],
    traits: [trait],
    patches: [{ target: 'base:brindew', op: 'set', path: 'stats.hp', value: 50 }],
  });
  assert.deepEqual([hash(full), hash(other('none', {}))], [1360083314, 1252263346]);
});

test('what goes wrong when packs meet', () => {
  const twice_ = base(pack({}), pack({})).packs[2];
  assert.deepEqual(twice_.errors, [{ path: 'id', key: 'twice', gaps: { value: 'moss' }, hint: null }]);
  const off = loadPacks([baseText, JSON.stringify(pack({})), JSON.stringify(pack({}))], ['moss']);
  assert.deepEqual(
    off.packs.map(p => p.state),
    ['on', 'off', 'off'],
  );
  assert.deepEqual(off.packs[2].errors, []);
  const lone = base(other('late', { requires: { moss: '>=1.0.0' } }), other('fine', {}));
  assert.deepEqual(lone.packs[1].errors, [
    { path: 'requires.moss', key: 'needsPack', gaps: { value: 'moss', range: '>=1.0.0' }, hint: null },
  ]);
  assert.deepEqual(
    lone.packs.map(p => p.state),
    ['on', 'broken', 'on'],
  );
  const ring = base(other('aa', { requires: { bb: '>=1.0.0' } }), other('bb', { requires: { aa: '>=1.0.0' } }));
  assert.deepEqual(ring.packs[1].errors, [{ path: 'requires', key: 'circle', gaps: { value: 'aa' }, hint: null }]);
  assert.deepEqual(said(pack({ moves: [MOVE, { ...MOVE, num: 2 }] })), [
    { path: 'moves[1].id', key: 'twice', gaps: { value: 'moss:drip' }, hint: null },
  ]);
  assert.deepEqual(said(pack({ moves: [MOVE, { ...MOVE, id: 'moss:two' }] })), [
    { path: 'moves[1].num', key: 'twice', gaps: { value: '1' }, hint: null },
  ]);
  const late = base(
    other('zz', { requires: { moss: '>=1.0.0' }, creatures: [{ ...CREATURE, id: 'zz:a', moves: [[1, 'moss:drip']] }] }),
    pack({}),
  );
  assert.deepEqual(
    late.packs.map(p => p.state),
    ['on', 'on', 'on'],
  );
});

test('patches: only what is listed can be touched, and refusals say why', () => {
  const why = (...args) => said(patch(...args)).map(({ path, key, gaps, hint }) => [path, key, gaps, hint]);
  assert.deepEqual(why('set', 'stats.hp', 1, 'base:brindw'), [['patches[0].target', 'notFound', { value: 'base:brindw' }, 'base:brindew']]);
  assert.deepEqual(why('set', 'types', []), [['patches[0].path', 'badPatch', { value: 'types' }, null]]);
  assert.deepEqual(why('add', 'gift', 1), [['patches[0]', 'badOp', { value: 'add' }, null]]);
  assert.deepEqual(why('set', 'stats.hp', 500), [['patches[0].value', 'needWhole', { lo: 30, hi: 110 }, null]]);
  assert.deepEqual(why('remove', 'moves', 'x')[0][1], 'badOp');
  assert.deepEqual(why('remove', 'gift', 'x')[0][1], 'badOp');
  assert.deepEqual(why('multiply', 'gift', 2)[0][1], 'badOp');
  assert.deepEqual(why('append', 'about', 2)[0][1], 'badOp');
  assert.deepEqual(why('add', 'stats.hp', '1')[0][1], 'badOp');
  const allowed = {
    'creatures base:brindew': [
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
    'moves base:drip_tap': ['power', 'breath', 'effects', 'show'],
    'traits base:full_bowl': ['about'],
    'gifts base:honey_crumb': ['about'],
    'people base:juno': ['lines'],
    'rivals base:corin_dawn': ['mind', 'habits', 'team'],
    'areas base:dawn_valley': ['signs', 'level', 'sky', 'mist', 'ground', 'changes'],
    'quests base:one_notch': ['name'],
    'phases base:dawn': ['areas', 'quests'],
  };
  for (const [what, paths] of Object.entries(allowed)) {
    const [kind, id] = what.split(' ');
    const item = base().content[kind].get(id);
    for (const path of paths) {
      const now = path.split('.').reduce((o, n) => o?.[n], item);
      if (now !== undefined) assert.deepEqual(why('set', path, now, id), [], `${what} ${path}`);
    }
    for (const path of ['id', 'num', 'name.en'])
      if (!paths.includes(path)) assert.equal(why('set', path, 1, id)[0][1], 'badPatch', `${what} ${path}`);
  }
});

test('patches: the right thing done to the right kind of thing', () => {
  for (const args of [
    ['append', 'stats.hp', 1],
    ['add', 'moves', [1, 'base:drip_tap']],
    ['multiply', 'moves', [1, 'base:drip_tap']],
  ])
    assert.deepEqual(
      said(patch(...args)).map(e => e.key),
      ['badOp'],
      args.join(),
    );
  const less = brindew(base(patch('remove', 'moves', [1, 'base:drip_tap'])));
  assert.deepEqual(less.moves, brindew(base()).moves.slice(1));
  assert.deepEqual(base(patch('set', 'look.idle', { kind: 'hop', sped: 1 })).packs[1].warnings, [
    { path: 'patches[0].value', key: 'unknownField', gaps: { field: 'sped' }, hint: 'speed' },
  ]);
});

test('patches: what they leave marked', () => {
  const r = base(
    { ...patch('add', 'stats.hp', -1), id: 'aa' },
    { ...patch('set', 'look.idle', { kind: 'hop' }), id: 'bb' },
    { ...patch('set', 'about', en('x')), id: 'cc' },
  );
  assert.deepEqual([...r.content.touched], [['base:brindew', ['aa']]]);
  assert.deepEqual(
    [...r.content.changes],
    [
      ['base:brindew look.idle', 'bb'],
      ['base:brindew about', 'cc'],
    ],
  );
  const broken_ = base({ ...patch('set', 'stats.hp', 50), id: 'aa' }, { ...patch('set', 'stats.hp', 500), id: 'bb' });
  assert.deepEqual([broken_.clashes, brindew(broken_).stats.hp], [[], 50]);
});

test('what each part of a pack touches', () => {
  const affects = more => base(other('odd', more)).packs[1].affects;
  const by = path => affects({ patches: [{ target: 'x', op: 'set', path }] });
  for (const path of ['stats.hp', 'likes', 'gift', 'moves', 'power', 'breath', 'effects', 'team', 'mind', 'habits'])
    assert.equal(by(path), 'battle', path);
  for (const path of ['lines', 'signs', 'level', 'name', 'x.look', 'x.stats']) assert.equal(by(path), 'world', path);
  for (const path of ['look.body', 'show', 'about']) assert.equal(by(path), 'looks', path);
  for (const kind of ['creatures', 'moves', 'traits']) assert.equal(affects({ [kind]: [{}] }), 'battle', kind);
  for (const kind of ['gifts', 'people', 'rivals', 'areas', 'quests', 'phases']) assert.equal(affects({ [kind]: [{}] }), 'world', kind);
  assert.equal(affects({ creatures: [], gifts: [], patches: 'moves' }), 'looks');
  assert.equal(affects({ creatures: 'all' }), 'looks');
});

test('a thing without a proper name is refused, and never stops the others', () => {
  const lost = { ...CREATURE, moves: [[1, 'moss:drop']] };
  for (const kind of KINDS)
    for (const item of [{}, { id: 7 }, { id: null }, { id: ['moss:a'] }]) {
      const r = base(
        pack({
          creatures: [lost],
          areas: [change(AREA, 'legend.m', 'moss:lost')],
          [kind]: [item, ...(kind === 'creatures' ? [lost] : [])],
        }),
      );
      assert.deepEqual(
        r.packs.map(p => p.state),
        ['on', 'broken'],
        `${kind} ${JSON.stringify(item)}`,
      );
      assert.ok(r.packs[1].errors.some(e => e.path.startsWith(`${kind}[0]`)));
    }
  const parts = [null, 7, 'x', [], {}, true, -1, [[]], [{}], { en: 7 }];
  const fields = ['id', 'num', 'types', 'stats', 'moves', 'likes', 'look', 'trait', 'gift', 'grows', 'name'];
  for (const field of fields)
    for (const part of parts) assert.ok(['on', 'broken'].includes(base(pack({ creatures: [{ ...lost, [field]: part }] })).packs[1].state));
  for (const field of Object.keys(AREA))
    for (const part of parts) assert.ok(['on', 'broken'].includes(base(pack({ areas: [{ ...AREA, [field]: part }] })).packs[1].state));
});
