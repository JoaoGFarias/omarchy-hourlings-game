import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BUDGET, CHECKS, KINDS, LIMITS, crc32, find, inRange, loadPacks, nearest, readPack, weight } from '../src/packs.js';
import { base, baseText } from '../testlib/base.js';

const en = text => ({ en: text }), BASE = JSON.parse(baseText);
const MOVE = { id: 'moss:drip', num: 1, name: en('Drip'), type: 'base:dew', power: 40, breath: 2, effects: [] };
const CREATURE = { id: 'moss:mossling', num: 1, name: en('Mossling'), about: en('Small.'), types: ['base:dew'], stats: { hp: 60, might: 50, guard: 60, speed: 60 }, moves: [[1, 'moss:drip'], [5, 'base:lullaby']], likes: [{ when: 'waited' }], look: { plan: 'blob', palette: ['#112233', '#445566', '#778899'], parts: [{ kind: 'eyes', shape: 'round' }] } };
const AREA = { id: 'moss:glade', name: en('Glade'), sky: ['#112233', '#445566'], level: [3, 5], legend: { '#': 'trees', '.': 'grass', C: 'camp', m: 'moss:mossling' }, map: ['####', '#C.m', '####'] };
const pack = more => ({ format: 1, id: 'moss', version: '1.0.0', name: en('Moss'), authors: ['A'], license: 'CC0-1.0', requires: { base: '>=1.0.0 <2.0.0' }, creatures: [CREATURE], moves: [MOVE], ...more });
const change = (item, path, value) => { const copy = structuredClone(item), names = path.split('.'), last = names.pop(), holder = names.reduce((o, n) => o[n], copy); if (value === undefined) delete holder[last]; else holder[last] = value; return copy; };
const problems = p => { const r = base(p), mine = r.packs[1]; return mine.errors.map(e => [e.path, e.key, e.hint].filter(x => x !== null).join(' ')); };
const wrong = (path, value) => problems(pack({ creatures: [change(CREATURE, path, value)] }));

test('the base game is a pack, and goes through the same door without a word', () => {
  const { packs, content, order, clashes } = base(); assert.deepEqual([packs[0].state, packs[0].errors, packs[0].warnings, packs[0].affects], ['on', [], [], 'battle']); assert.deepEqual(order, ['base']); assert.deepEqual(clashes, []);
  assert.equal(content.creatures.size, 16); assert.equal(content.moves.size, BASE.moves.length); assert.equal(find(content, 'gifts', 'base:honey_crumb').name.en, 'Honey crumb');
});
test('the example pack in the repository works', () => { const r = base(fs.readFileSync(new URL('../examples/moonmarsh.json', import.meta.url), 'utf8')); assert.deepEqual(r.packs[1].errors, []); assert.deepEqual(r.packs[1].warnings, []); assert.equal(r.packs[1].state, 'on'); });
test('a good pack adds its things', () => { const r = base(pack({ areas: [AREA] })); assert.deepEqual(r.packs[1].errors, []); assert.equal(r.packs[1].state, 'on'); assert.ok(r.content.creatures.has('moss:mossling')); assert.deepEqual(r.order, ['base', 'moss']); });

test('the checksum is the usual CRC-32', () => assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926));
test('a word that isn’t known gets the nearest that is', () => {
  assert.equal(nearest('dewy', ['base:bloom', 'base:dew']), 'base:dew'); assert.equal(nearest('base:dwe', ['base:bloom', 'base:dew']), 'base:dew'); assert.equal(nearest('elephant', ['base:dew']), null); assert.equal(nearest('kindd', ['kind', 'kinds']), 'kind');
});
test('version ranges', () => {
  for (const [v, range, yes] of [['1.2.3', '>=1.0.0 <2.0.0', true], ['2.0.0', '>=1.0.0 <2.0.0', false], ['1.2.3', '=1.2.3', true], ['1.2.4', '=1.2.3', false], ['1.10.0', '>1.9.9', true], ['1.0.0', '>1.0.0', false], ['1.0.0', '<=1.0.0', true], ['0.9.0', '>=1.0.0', false]]) assert.equal(inRange(v, range), yes, `${v} ${range}`);
});

test('a file that isn’t a pack says where it goes wrong', () => {
  const first = text => { const { errors, pack: p } = readPack(text); assert.equal(p, null); return errors[0]; };
  assert.deepEqual(first('{\n  "a": 1,\n  oops }').gaps, { line: 3, column: 3 }); assert.equal(first('{"a": ').key, 'notJson'); assert.equal(first('[]').key, 'needObject'); assert.equal(first('null').key, 'needObject'); assert.equal(first('7').key, 'needObject');
  assert.equal(first(' '.repeat(LIMITS.bytes + 1)).key, 'tooBig'); assert.equal(first('{"format": 2}').key, 'newFormat');
});
test('hostile files are turned away before anything is used', () => {
  const first = text => { const { errors: [e] } = readPack(text); return `${e.path} ${e.key}`; };
  assert.equal(first('{"look": {"__proto__": {"x": 1}}}'), 'look badKey'); assert.equal(first('{"constructor": 1}'), ' badKey'); assert.equal(first('{"a": [{"prototype": 1}]}'), 'a[0] badKey');
  assert.match(first('['.repeat(20) + ']'.repeat(20)), /needObject/); assert.match(first(`{"a": ${'['.repeat(20)}${']'.repeat(20)}}`), /tooDeep/); const deep = readPack(`{"a": ${'['.repeat(200000)}${']'.repeat(200000)}}`); assert.ok(['tooDeep', 'notJson'].includes(deep.errors[0].key));
  assert.equal({}.x, undefined);
  for (const text of ['<img src=x onerror=alert(1)>', 'see http://a.b', 'www.a.b', 'a\u202eb', 'a\u0000b']) assert.deepEqual(problems(pack({ about: en(text) })), ['about.en plainText']);
  for (const more of [{ id: '../x' }, { id: 7 }, { name: 7 }, { requires: [] }, { requires: { base: 'latest' } }, { requires: { base: 7 } }, { creatures: 'all' }, { creatures: [7] }, { patches: [7] }, { version: '1' }, { aliases: 3 }, { authors: [] }, { creatures: Array(201).fill(CREATURE) }]) { const r = base(pack(more)); assert.equal(r.packs[1].state, 'broken', JSON.stringify(more).slice(0, 60)); assert.equal(r.packs[0].state, 'on'); }
});
test('all or nothing: a pack with one mistake adds nothing, and the game goes on', () => {
  const r = base(pack({ creatures: [CREATURE, change(change(CREATURE, 'id', 'moss:two'), 'num', 1)] })); assert.equal(r.packs[1].state, 'broken'); assert.deepEqual(r.packs[1].errors.map(e => e.path), ['creatures[1].num']); assert.equal(r.content.creatures.has('moss:mossling'), false); assert.equal(r.content.creatures.size, 16);
});

test('messages name the exact place, and the word that was probably meant', () => {
  assert.deepEqual(wrong('types', ['dewy']), ['creatures[0].types[0] notFound base:dew']);
  assert.deepEqual(wrong('moves', [[1, 'moss:drop']]), ['creatures[0].moves[0][1] notFound moss:drip']);
  assert.deepEqual(wrong('look.plan', 'blub'), ['creatures[0].look.plan notOne blob']);
  assert.deepEqual(wrong('look.palette', ['red', '#112233', '#112233']), ['creatures[0].look.palette[0] needColour']);
  assert.deepEqual(wrong('likes', [{ when: 'waitted' }]), ['creatures[0].likes[0].when notOne waited']);
  assert.deepEqual(wrong('likes', [7]), ['creatures[0].likes[0] needObject']);
  assert.deepEqual(wrong('types', [7]), ['creatures[0].types[0] notFound']); assert.deepEqual(wrong('look.plan', 7), ['creatures[0].look.plan notOne']); assert.deepEqual(wrong('look.plan', { a: 1 }), ['creatures[0].look.plan notOne']);
});
test('every field is checked for what it is', () => {
  assert.deepEqual(wrong('stats.hp', 1000), ['creatures[0].stats.hp needWhole']); assert.deepEqual(wrong('stats.hp', 60.5), ['creatures[0].stats.hp needWhole']); assert.deepEqual(wrong('stats.hp', '60'), ['creatures[0].stats.hp needWhole']);
  assert.deepEqual(wrong('look.body', { w: 9 }), ['creatures[0].look.body.w needNumber']); assert.deepEqual(wrong('name', 'Mossling'), ['creatures[0].name needWords']); assert.deepEqual(wrong('name', { pt: 'Musgo' }), ['creatures[0].name needWords']);
  assert.deepEqual(wrong('about', en(' ')), ['creatures[0].about.en needText']); assert.deepEqual(wrong('about', en('x'.repeat(601))), ['creatures[0].about.en needText']); assert.deepEqual(wrong('about', en(7)), ['creatures[0].about.en needText']);
  assert.deepEqual(wrong('stats', undefined), ['creatures[0] missing']); assert.deepEqual(wrong('stats', 7), ['creatures[0].stats needObject']); assert.deepEqual(wrong('moves', 7), ['creatures[0].moves needList']); assert.deepEqual(wrong('moves', []), ['creatures[0].moves needList']);
  assert.deepEqual(wrong('moves', [[1]]), ['creatures[0].moves[0] needPair']); assert.deepEqual(wrong('moves', [7]), ['creatures[0].moves[0] needPair']); assert.deepEqual(wrong('moves', [[2, 'moss:drip']]), ['creatures[0].moves needFirst']);
  assert.deepEqual(wrong('id', 'base:mossling'), ['creatures[0].id notOwn']); assert.deepEqual(wrong('id', undefined), ['creatures[0] missing']); assert.deepEqual(wrong('id', 'Moss'), ['creatures[0].id notOwn']);
});
test('nobody is stronger than the rest', () => {
  assert.deepEqual(wrong('stats', { hp: 100, might: 100, guard: 100, speed: 100 }), ['creatures[0].stats tooStrong']);
  const grows = { to: 'base:fontlever', level: 10 }; assert.deepEqual(problems(pack({ creatures: [{ ...CREATURE, grows, stats: { hp: 60, might: 60, guard: 60, speed: 60 } }] })), ['creatures[0].stats tooStrong']); assert.deepEqual(problems(pack({ creatures: [{ ...CREATURE, grows }] })), []);
  assert.deepEqual(problems(pack({ creatures: [{ ...CREATURE, grows: { to: 'moss:mossling', level: 10 } }] })), ['creatures[0].grows.to circle']);
  const move = more => problems(pack({ moves: [{ ...MOVE, ...more }] })); assert.deepEqual(move({ power: 60 }), ['moves[0] overBudget']); assert.deepEqual(move({ power: 60, breath: 4 }), []); assert.deepEqual(move({ priority: 1 }), ['moves[0] overBudget']); assert.deepEqual(move({ effects: [{ do: 'fly' }] }), ['moves[0].effects[0].do notOne']);
  for (const m of BASE.moves) assert.ok(weight(m) <= BUDGET[m.breath], m.id);
  const cost = effect => weight({ effects: [effect] }); assert.deepEqual([{ do: 'status', to: 'self' }, { do: 'breath', to: 'foe', amount: -2 }, { do: 'breath', to: 'foe', amount: 2 }, { do: 'tire', to: 'foe', amount: 10 }, { do: 'tire', to: 'self', amount: 10 }, { do: 'cleanse' }].map(cost), [0, 16, 0, 20, 0, 10]);
});
test('traits: a moment needs an effect, and within reason', () => {
  const trait = more => problems(pack({ traits: [{ id: 'moss:t', num: 1, name: en('T'), about: en('T'), ...more }] })), heal = n => [{ do: 'heal', amount: n }];
  assert.deepEqual(trait({ hook: 'turn' }), ['traits[0] missing']); assert.deepEqual(trait({ effects: heal(3) }), ['traits[0] missing']); assert.deepEqual(trait({ hook: 'turn', effects: heal(20) }), ['traits[0] overBudget']); assert.deepEqual(trait({ hook: 'turn', effects: heal(3) }), []); assert.deepEqual(trait({ immune: ['drowsy'] }), []);
});
test('a field nobody knows is a warning, with a guess', () => {
  const r = base(pack({ creatures: [{ ...CREATURE, tipes: 1 }], colour: 1, about: { en: 'x', klingon: 'y' } })); assert.equal(r.packs[1].state, 'on'); assert.deepEqual(r.packs[1].warnings.map(w => [w.path, w.hint]), [['colour', null], ['about.klingon', null], ['creatures[0].tipes', 'types']]);
});
test('maps: a rectangle, known signs, a camp, and nothing out of reach', () => {
  const area = (path, value) => problems(pack({ areas: [change(AREA, path, value)] }));
  assert.deepEqual(area('map', ['####', '#C.', '####']), ['areas[0].map[1] mapSize']); assert.deepEqual(area('map', ['####', '#Cm?', '####']), ['areas[0].map[1] mapSign']); assert.deepEqual(area('map', ['####', '#..m', '####']), ['areas[0].map noCamp']);
  assert.deepEqual(area('map', ['####', 'C.#m', '####']), ['areas[0].map[1] cutOff']); assert.deepEqual(area('map', ['####', '#C.m', 7]), ['areas[0].map[2] mapSize']); assert.deepEqual(area('map', ['####', '#C.m', 'C###']), []);
  assert.deepEqual(area('legend', 7), ['areas[0].legend needObject']); assert.deepEqual(area('legend.m', 'moss:moslin'), ['areas[0].legend.m notFound moss:mossling']);
});
test('quests: a step has one verb, and flags are your own', () => {
  const quest = step => problems(pack({ quests: [{ id: 'moss:q', name: en('Q'), start: { when: 'flag', flag: 'base:dawn_wound' }, steps: [step] }] }));
  assert.deepEqual(quest({ say: en('Hi'), by: 'base:juno', if: '!base:dawn_wound' }), []); assert.deepEqual(quest({ sing: 1 }), ['quests[0].steps[0] needStep']); assert.deepEqual(quest(7), ['quests[0].steps[0] needStep']);
  assert.deepEqual(quest({ set: 'base:x' }), ['quests[0].steps[0].set notOwn']); assert.deepEqual(quest({ set: 'X' }), ['quests[0].steps[0].set badId']); assert.deepEqual(quest({ set: 'moss:x' }), []); assert.deepEqual(quest({ rest: false }), ['quests[0].steps[0].rest notOne']);
  assert.deepEqual(quest({ until: { when: 'won', rival: 'base:corin_dwn' } }), ['quests[0].steps[0].until.rival notFound base:corin_dawn']);
});

const other = (id, more) => ({ format: 1, id, version: '1.0.0', name: en(id), authors: ['A'], license: 'CC0-1.0', ...more });
test('packs wait for what they need, whatever order they come in', () => {
  const late = other('late', { requires: { moss: '>=1.0.0' }, creatures: [{ ...CREATURE, id: 'late:one' }] }), r = base(late, pack({})); assert.deepEqual(r.order, ['base', 'moss', 'late']); assert.ok(r.packs.every(p => p.state === 'on'));
  assert.deepEqual(base(other('hopes', { optional: { moss: '>=1.0.0', nobody: '>=1.0.0' } }), pack({})).order, ['base', 'moss', 'hopes']);
  const alone = base(late).packs[1]; assert.equal(alone.state, 'broken'); assert.deepEqual(alone.errors[0].gaps, { value: 'moss', range: '>=1.0.0' });
  assert.equal(base(late, pack({ version: '0.1.0' })).packs[1].errors[0].key, 'needsPack'); assert.equal(base(late, pack({ creatures: [7] })).packs[1].errors[0].key, 'needsPack');
  const ring = base(other('aa', { requires: { bb: '>=1.0.0' } }), other('bb', { requires: { aa: '>=1.0.0' } })); assert.deepEqual(ring.packs.slice(1).map(p => p.errors[0].key), ['circle', 'circle']);
  assert.equal(base(other('me', { requires: { me: '=1.0.0' } })).packs[1].state, 'on');
});
test('packs can be switched off, and what needs them stops too', () => {
  const late = JSON.stringify(other('late', { requires: { moss: '>=1.0.0' } })), r = loadPacks([baseText, JSON.stringify(pack({})), late], ['moss']); assert.deepEqual(r.packs.map(p => p.state), ['on', 'off', 'broken']); assert.equal(r.content.creatures.size, 16);
});
test('the same pack twice counts once', () => { const r = base(pack({}), pack({})); assert.deepEqual(r.packs.map(p => p.state), ['on', 'on', 'broken']); assert.equal(r.packs[2].errors[0].key, 'twice'); });
test('two things with one id is a mistake', () => assert.deepEqual(problems(pack({ moves: [MOVE, { ...MOVE, num: 2 }] })), ['moves[1].id twice']));
test('a file that is no pack at all is listed as broken', () => { const r = base('nonsense'); assert.deepEqual([r.packs[1].id, r.packs[1].state, r.packs[1].name, r.packs[1].version], ['', 'broken', {}, '']); });

const patch = (op, path, value, target = 'base:brindew') => other('tweak', { patches: [{ target, op, path, ...(value === undefined ? {} : { value }) }] }), brindew = r => r.content.creatures.get('base:brindew');
test('patches: set, add, multiply, append and remove', () => {
  const was = brindew(base()); assert.equal(brindew(base(patch('set', 'stats.speed', 40))).stats.speed, 40); assert.equal(brindew(base(patch('add', 'stats.hp', -5))).stats.hp, was.stats.hp - 5); assert.equal(brindew(base(patch('multiply', 'stats.hp', 0.9))).stats.hp, Math.round(was.stats.hp * 0.9));
  assert.deepEqual(brindew(base(patch('append', 'moves', [2, 'base:bask']))).moves.at(-1), [2, 'base:bask']); assert.equal(brindew(base(patch('remove', 'moves', [1, 'base:morning_sip']))).moves.length, was.moves.length - 1);
  assert.deepEqual(brindew(base(patch('set', 'look.palette', ['#000000', '#111111', '#222222']))).look.palette[0], '#000000'); assert.equal(base(patch('append', 'signs', en('East'), 'base:dawn_valley')).content.areas.get('base:dawn_valley').signs.length, 2);
  const bare = other('bare', { creatures: [], areas: [{ ...AREA, id: 'bare:glade', legend: { '#': 'trees', '.': 'grass', C: 'camp', m: 'grass' } }], patches: [{ target: 'bare:glade', op: 'append', path: 'signs', value: en('Hi') }] }); assert.deepEqual(base(bare).content.areas.get('bare:glade').signs, [en('Hi')]);
  assert.deepEqual(brindew(base()), was, 'the base game itself is untouched');
});
test('patches that can’t be are refused, with the reason', () => {
  for (const [p, key, hint] of [[patch('set', 'stats.hp', 40, 'base:brindw'), 'notFound', 'base:brindew'], [patch('set', 'id', 'x'), 'badPatch'], [patch('set', 'types', []), 'badPatch'], [patch('add', 'gift', 1), 'badOp'], [patch('multiply', 'stats.hp', 'x'), 'badOp'], [patch('append', 'gift', 1), 'badOp'], [patch('remove', 'moves', [9, 'x']), 'badOp'], [patch('set', 'stats.hp', 500), 'needWhole'], [patch('add', 'stats.hp', 40), 'tooStrong'], [patch('set', 'stats.hp'), 'needWhole']]) {
    const r = base(p); assert.equal(r.packs[1].state, 'broken'); assert.equal(r.packs[1].errors[0].key, key); if (hint) assert.equal(r.packs[1].errors[0].hint, hint);
  }
  assert.equal(base(patch('fold', 'gift', 1)).packs[1].errors[0].key, 'notOne');
});
test('two packs that set one thing: the later wins, and it is said', () => {
  const a = { ...patch('set', 'stats.hp', 50), id: 'aa' }, b = { ...patch('set', 'stats.hp', 55), id: 'bb' }, c = { ...patch('add', 'stats.hp', 1), id: 'cc' }, r = base(a, b, c); assert.equal(brindew(r).stats.hp, 56); assert.deepEqual(r.clashes, [{ target: 'base:brindew', path: 'stats.hp', first: 'aa', last: 'bb' }]);
  assert.deepEqual(r.content.touched.get('base:brindew'), ['aa', 'bb', 'cc']);
  const twice = patch('set', 'stats.hp', 50); twice.patches.push(twice.patches[0]); assert.deepEqual(base(twice).clashes, [], 'a pack can’t clash with itself');
});
test('old names lead to new ones, for your own things only', () => {
  const r = base(pack({ aliases: { 'moss:old': 'moss:mossling' }, patches: [{ target: 'moss:old', op: 'set', path: 'stats.hp', value: 55 }] })); assert.equal(find(r.content, 'creatures', 'moss:old').stats.hp, 55);
  assert.deepEqual(problems(pack({ aliases: { 'base:old': 'moss:mossling' } })), ['aliases.base:old notOwn']); assert.deepEqual(problems(pack({ aliases: { 'moss:old': 'moss:mosling' } })), ['aliases.moss:old notFound moss:mossling']);
});
test('what a pack touches is worked out, not believed', () => {
  const affects = p => base(p).packs[1].affects; assert.equal(affects(pack({})), 'battle'); assert.equal(affects(patch('set', 'stats.hp', 50)), 'battle'); assert.equal(affects(patch('set', 'look.palette', [])), 'looks'); assert.equal(affects(patch('append', 'signs', en('x'), 'base:dawn_valley')), 'world'); assert.equal(affects(other('tiny', { gifts: [{ id: 'tiny:g', name: en('g'), about: en('g') }] })), 'world'); assert.equal(affects(other('odd', { patches: [null] })), 'world'); assert.equal(affects(other('none', {})), 'looks');
});
test('the fingerprint follows what matters in a match, not words or colours', () => {
  const hash = p => base(p).packs[1].hash; assert.equal(hash(pack({})), hash(pack({ creatures: [{ ...CREATURE, name: en('Other') }] }))); assert.notEqual(hash(pack({})), hash(pack({ creatures: [change(CREATURE, 'stats.hp', 61)] }))); assert.notEqual(hash(patch('set', 'stats.hp', 50)), hash(patch('set', 'stats.hp', 51))); assert.equal(hash(patch('set', 'look.palette', ['#000000', '#111111', '#222222'])), hash(patch('set', 'look.palette', ['#000001', '#111111', '#222222'])));
});
test('every kind has a checker', () => assert.deepEqual(Object.keys(CHECKS).sort(), [...KINDS].sort()));
