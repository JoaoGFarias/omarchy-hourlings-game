import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAL,
  EFFECTS,
  LEAVES,
  STATUSES,
  active,
  against,
  allowed,
  awake,
  beginMatch,
  blow,
  choices,
  costOf,
  growth,
  makeFighter,
  multiplier,
  pace,
  play,
  strength,
} from '../src/battle.js';

const MOVE = { id: 'tap', type: 'dew', power: 40, breath: 2, priority: 0, effects: [] };
const rest = { do: 'rest' };
const use = n => ({ do: 'move', n });
const to = n => ({ do: 'switch', to: n });
const one = (types = ['dew'], moves = [MOVE], more = {}) =>
  makeFighter({
    creature: more.name ?? types[0],
    types,
    level: more.level ?? 1,
    moves: moves.map(m => ({ ...MOVE, ...m })),
    stats: { hp: 100, might: 60, guard: 60, speed: 60, ...more.stats },
    trait: more.trait,
  });
const match = (a, b, more = {}) => beginMatch({ teams: [[a].flat(), [b].flat()], seed: 7, ...more }).state;
const has = (events, type) => events.filter(e => e.type === type);
const after = (s, ...turns) => turns.reduce((now, [a, b]) => play(now, a, b).state, s);
const effect = (...effects) => ({ power: 0, effects });
const hurtBy = (events, side) =>
  has(events, 'hurt')
    .filter(e => e.side === side && e.how === 'hit')
    .reduce((sum, e) => sum + e.amount, 0);

test('every hour beats the next two, and is weak against the two before it', () => {
  DIAL.forEach((type, i) => {
    const met = n => against(type, DIAL[(i + n) % 6]);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(met), [1, 1.4, 1.4, 1, 0.75, 0.75]);
  });
});

test('two types multiply, between a half and double', () => {
  assert.equal(multiplier('dew', ['bloom', 'hush']), 1.4 * 0.75);
  assert.equal(multiplier('dew', ['bloom', 'blaze']), 1.4 * 1.4);
  assert.equal(multiplier('dew', ['gloam', 'hush']), 0.5625);
  assert.equal(multiplier('dew', ['bloom', 'blaze', 'blaze']), 2);
  assert.equal(multiplier('dew', ['gloam', 'hush', 'hush']), 0.5);
  assert.deepEqual([1.4, 1, 0.75, 1.1, 0.9].map(strength), ['strong', 'even', 'weak', 'even', 'even']);
});

test('only health and damage grow with the level', () => {
  const small = one();
  const big = one(['dew'], [MOVE], { level: 21 });
  assert.equal(growth(21), 2);
  assert.equal(big.max, small.max * 2);
  assert.equal(big.guard, small.guard);
  const hits = [small, big].map(f => hurtBy(play(match(f, one(['dew'], [MOVE], { stats: { hp: 900 } })), use(0), rest).events, 1));
  assert.ok(Math.abs(hits[1] / hits[0] - 2) < 0.3, hits.join());
});

test('the state that was given stays as it was, and the same seed gives the same match', () => {
  const s = match(one(), one());
  const copy = structuredClone(s);
  const a = play(s, use(0), use(0));
  assert.deepEqual(s, copy);
  assert.deepEqual(play(s, use(0), use(0)), a);
  const other = beginMatch({ teams: s.sides.map(x => x.team), seed: 99 }).state;
  const spread = new Set(Array.from({ length: 40 }, (_, seed) => hurtBy(play({ ...s, seed }, use(0), rest).events, 1)));
  assert.notEqual(other.seed, s.seed);
  assert.deepEqual([...spread].sort(), [10, 11]); // 0.24 × 40 × 1.1 = 10.56, give or take 5%
});

test('damage: strong and weak hours, the same hour, might against guard', () => {
  const hit = (move, foe, more) => hurtBy(play(match(one(['kiln'], [{ ...move, power: 85 }], more), one(foe)), use(0), rest).events, 1);
  assert.ok(Math.abs(hit({ type: 'kiln' }, ['kiln']) - 22.4) < 2);
  assert.ok(Math.abs(hit({ type: 'dew' }, ['kiln']) - 20.4) < 2);
  assert.ok(Math.abs(hit({ type: 'kiln' }, ['gloam']) - 31.4) < 2.5);
  assert.ok(Math.abs(hit({ type: 'kiln' }, ['blaze']) - 16.8) < 2);
  assert.ok(hit({ type: 'kiln' }, ['kiln'], { stats: { might: 120 } }) > 40);
  assert.equal(hit({ type: 'kiln' }, ['blaze'], { stats: { might: 0.1 } }), 1, 'a hit always takes something');
});

test('a strong hit leaves the mark of its hour, and an even one does not', () => {
  for (const type of DIAL) {
    const foe = DIAL[(DIAL.indexOf(type) + 1) % 6];
    const s = play(match(one([type], [{ type }]), one([foe])), use(0), rest);
    assert.equal(has(s.events, 'status')[0].status, LEAVES[type]);
  }
  assert.equal(has(play(match(one(), one()), use(0), rest).events, 'status').length, 0);
});

test('Breath: a move costs, three come back each turn, and ten is all there is', () => {
  let s = after(match(one(['dew'], [{ breath: 6 }]), one()), [use(0), rest]);
  assert.equal(active(s, 0).breath, 7);
  assert.equal(active(s, 1).breath, 10);
  s = after(s, [use(0), rest]);
  assert.equal(active(s, 0).breath, 4);
  s = after(s, [rest, rest]);
  assert.equal(active(s, 0).breath, 9, 'waiting gives two more');
});

test('overreach: up to two Breath short, for 8% of health each', () => {
  const s = after(match(one(['dew'], [{ breath: 6 }]), one(['dew'], [MOVE], { stats: { hp: 900 } })), [use(0), rest], [use(0), rest]);
  assert.ok(allowed(s, 0, use(0)));
  const r = play(s, use(0), rest);
  const cost = has(r.events, 'hurt').find(e => e.how === 'overreach');
  assert.equal(cost.amount, 16);
  assert.equal(active(r.state, 0).breath, 3);
  assert.equal(allowed(r.state, 0, use(0)), false);
  assert.throws(() => play(r.state, use(0), rest), /side 0/);
});

test('someone can overreach until they doze', () => {
  const s = match(one(['dew'], [{ breath: 6 }], { stats: { hp: 10 } }), one(['dew'], [MOVE], { stats: { hp: 900 } }));
  active(s, 0).breath = 4;
  active(s, 0).hp = 1;
  const r = play(s, use(0), rest);
  assert.deepEqual(r.state.over, { winner: 1, how: 'dozed' });
  assert.equal(r.events.at(-1).type, 'over');
  assert.throws(() => play(r.state, rest, rest), /over/);
});

test('someone who tired themselves out pays nothing more', () => {
  const f = one(['dew'], [{ ...effect({ do: 'tire', to: 'self', amount: 20 }), breath: 6 }]);
  Object.assign(f, { hp: 5, breath: 4 });
  assert.deepEqual(
    has(play(match(f, one()), use(0), rest).events, 'hurt').map(e => e.how),
    ['tire'],
  );
});

test('who goes first: switches, then quiet things, then priority, then speed, then luck', () => {
  const fast = one(['dew'], [MOVE], { stats: { speed: 90 } });
  const slow = one(['dew'], [MOVE, { priority: 1 }], { stats: { speed: 30 } });
  const first = (s, a, b) => play(s, a, b).events.find(e => ['move', 'rest', 'leaves'].includes(e.type)).side;
  assert.equal(first(match(slow, fast), use(0), use(0)), 1);
  assert.equal(first(match(slow, fast), use(1), use(0)), 0);
  assert.equal(first(match(slow, fast), rest, use(0)), 0);
  assert.equal(first(match([slow, slow], fast), to(1), rest), 0);
  assert.equal(first(match(fast, [slow, slow]), rest, to(1)), 1);
  const tied = new Set(Array.from({ length: 30 }, (_, seed) => first({ ...match(one(), one()), seed }, use(0), use(0))));
  assert.equal(tied.size, 2);
});

test('soaked: half the speed', () => {
  const s = match(
    one(['dew'], [MOVE], { stats: { speed: 70 } }),
    one(['dew'], [effect({ do: 'status', to: 'foe', status: 'soaked', turns: 3 })]),
  );
  assert.equal(pace(active(s, 0)), 70);
  assert.equal(pace(active(after(s, [rest, use(0)]), 0)), 35);
});

test('tangled: can’t switch, and it ends by itself', () => {
  let s = match([one(), one()], one(['dew'], [effect({ do: 'status', to: 'foe', status: 'tangled', turns: 2 }), MOVE]));
  s = after(s, [rest, use(0)]);
  assert.equal(allowed(s, 0, to(1)), false);
  const r = play(s, rest, rest);
  assert.deepEqual(has(r.events, 'clear'), [{ type: 'clear', side: 0, status: 'tangled' }]);
  assert.ok(allowed(r.state, 0, to(1)));
});

test('dazzled: the next attack does 30% less, once', () => {
  const s = after(
    match(
      one(['dew'], [{ power: 85 }]),
      one(['dew'], [effect({ do: 'status', to: 'foe', status: 'dazzled', turns: 3 })], { stats: { hp: 900 } }),
    ),
    [rest, use(0)],
  );
  const r = play(s, use(0), rest);
  assert.ok(Math.abs(hurtBy(r.events, 1) - 15.7) < 1.5);
  assert.equal(active(r.state, 0).status, null);
  assert.ok(hurtBy(play(r.state, use(0), rest).events, 1) > 20);
});

test('smoulder: 6% each turn, three times', () => {
  let s = match(one(), one(['dew'], [effect({ do: 'status', to: 'foe', status: 'smoulder', turns: 3 })]));
  s = after(s, [rest, use(0)], [rest, rest], [rest, rest], [rest, rest]);
  assert.equal(active(s, 0).hp, 82);
});

test('muddled: moves cost one more. Drowsy: only one Breath comes back', () => {
  const by = status => {
    const s = match(one(), one(['dew'], [effect({ do: 'status', to: 'foe', status, turns: 3 })]));
    active(s, 0).breath = 2;
    return after(s, [use(0), use(0)]);
  };
  const muddled = by('muddled');
  assert.equal(costOf(active(muddled, 0), MOVE), 3);
  const asleep = by('drowsy');
  assert.ok(active(asleep, 0).breath <= 1);
});

test('one status at a time, and some can’t be given', () => {
  const both = [
    effect({ do: 'status', to: 'foe', status: 'drowsy', turns: 3 }),
    effect({ do: 'status', to: 'foe', status: 'soaked', turns: 3 }),
  ];
  assert.equal(active(after(match(one(), one(['dew'], both)), [rest, use(0)], [rest, use(1)]), 0).status, 'drowsy');
  const awake_ = one(['dew'], [MOVE], { trait: { id: 't', hook: undefined, immune: ['drowsy'] } });
  const r = play(match(awake_, one(['dew'], both)), rest, use(0));
  assert.equal(has(r.events, 'immune').length, 1);
  assert.equal(active(r.state, 0).status, null);
  assert.equal(active(play(r.state, rest, use(1)).state, 0).status, 'soaked');
});

test('what moves can do: heal, drain, breathe, shield, charge, cleanse, tire', () => {
  const doing = (effects, power = 0, set = () => {}) => {
    const s = match(one(['dew'], [{ power, effects }, MOVE]), one(['dew'], [MOVE]));
    set(active(s, 0), active(s, 1));
    return play(s, use(0), rest);
  };
  assert.equal(
    active(
      doing([{ do: 'heal', amount: 20 }], 0, me => {
        me.hp = 50;
      }).state,
      0,
    ).hp,
    70,
  );
  assert.equal(has(doing([{ do: 'heal', amount: 20 }]).events, 'heal').length, 0, 'nothing to heal');
  const drained = doing([{ do: 'drain', amount: 50 }], 80, me => {
    me.hp = 50;
  });
  assert.equal(active(drained.state, 0).hp, 50 + Math.round(hurtBy(drained.events, 1) / 2));
  assert.equal(active(doing([{ do: 'breath', to: 'foe', amount: -4 }]).state, 1).breath, 9);
  assert.equal(
    active(
      doing([{ do: 'breath', to: 'self', amount: 2 }], 0, me => {
        me.breath = 2;
      }).state,
      0,
    ).breath,
    5,
  );
  const cured = doing([{ do: 'cleanse' }], 0, me => {
    me.status = 'soaked';
    me.turns = 3;
  });
  assert.equal(active(cured.state, 0).status, null);
  assert.equal(has(doing([{ do: 'cleanse' }]).events, 'clear').length, 0);
  assert.equal(active(doing([{ do: 'tire', to: 'self', amount: 10 }]).state, 0).hp, 90);
  const shielded = play(doing([{ do: 'shield' }]).state, rest, use(0));
  assert.ok(hurtBy(shielded.events, 0) <= 6);
  assert.equal(active(shielded.state, 0).shield, false);
  const charged = play(doing([{ do: 'charge' }]).state, use(1), rest);
  assert.ok(hurtBy(charged.events, 1) >= 15);
  assert.equal(active(charged.state, 0).charged, false);
});

test('nothing more happens to someone who dozes', () => {
  const s = match(
    one(['bloom'], [{ power: 85, type: 'bloom', effects: [{ do: 'status', to: 'foe', status: 'soaked', turns: 2 }] }], {
      stats: { speed: 90 },
    }),
    [one(['blaze'], [MOVE], { trait: { id: 't', hook: 'struck', effects: [{ do: 'shield' }] } }), one()],
  );
  active(s, 1).hp = 3;
  const r = play(s, use(0), use(0));
  assert.deepEqual(
    r.events.filter(e => e.side === 1).map(e => e.type),
    ['hurt', 'dozes'],
  );
  assert.deepEqual(r.state.need, [false, true]);
  assert.deepEqual(choices(r.state, 0), [null]);
  assert.deepEqual(choices(r.state, 1), [to(1)]);
  assert.equal(allowed(r.state, 1, null), false);
  assert.equal(allowed(r.state, 1, to(0)), false);
  const next = play(r.state, null, to(1));
  assert.equal(active(next.state, 1).creature, 'dew');
  assert.deepEqual(next.state.need, [false, false]);
  assert.equal(next.state.turn, r.state.turn);
});

test('when both doze at once nobody wins, and both can be replaced at once', () => {
  const last = () => {
    const f = one(['dew'], [effect({ do: 'tire', to: 'foe', amount: 20 }, { do: 'tire', to: 'self', amount: 20 })]);
    f.hp = 5;
    return f;
  };
  const s = match(last(), last());
  assert.deepEqual(play(s, use(0), rest).state.over, { winner: null, how: 'dozed' });
  const two = play(match([last(), one()], [last(), one()]), use(0), rest).state;
  assert.deepEqual(two.need, [true, true]);
  assert.equal(awake(two, 0), 1);
  assert.equal(play(two, to(1), to(1)).state.sides[1].at, 1);
});

test('smoulder can decide a match after the moves', () => {
  const s = match(one(), one());
  Object.assign(active(s, 1), { hp: 2, status: 'smoulder', turns: 2 });
  assert.deepEqual(play(s, rest, rest).state.over, { winner: 0, how: 'dozed' });
});

test('switching leaves troubles behind, gives two Breath, and the newcomer takes the hit', () => {
  const s = match([one(), one(['hush'])], one());
  Object.assign(active(s, 0), { status: 'soaked', turns: 3, breath: 4, shield: true, charged: true });
  const r = play(s, to(1), use(0));
  const left = r.state.sides[0].team[0];
  assert.deepEqual([left.status, left.breath, left.shield, left.charged, left.hp], [null, 9, false, false, 100]);
  assert.ok(active(r.state, 0).hp < 100);
});

test('traits speak up at their moment', () => {
  const trait = (hook, effects) => ({ id: hook, hook, effects });
  const drain = [{ do: 'breath', to: 'foe', amount: -2 }];
  const who = (hook, effects) => one(['dew'], [MOVE], { trait: trait(hook, effects) });
  const opened = beginMatch({ teams: [[who('enter', drain)], [one()]], seed: 1 });
  assert.equal(active(opened.state, 1).breath, 8);
  assert.equal(opened.events[0].trait, 'enter');
  const left = play(match([who('leave', drain), one()], one()), to(1), rest);
  assert.equal(has(left.events, 'trait')[0].trait, 'leave');
  const turned = match(who('turn', [{ do: 'heal', amount: 4 }]), one());
  active(turned, 0).hp = 50;
  assert.equal(active(play(turned, rest, rest).state, 0).hp, 54);
  const struck = play(match(who('struck', [{ do: 'shield' }]), one()), rest, use(0));
  assert.equal(active(struck.state, 0).shield, true);
  const low = match(who('low', [{ do: 'shield' }]), one());
  active(low, 0).hp = 55;
  const once = play(low, rest, use(0));
  assert.equal(has(once.events, 'trait').length, 1);
  assert.equal(has(play(once.state, rest, use(0)).events, 'trait').length, 0, 'only the first time');
});

test('a move once shown stays shown', () => {
  const s = after(match(one(['dew'], [MOVE, MOVE]), one()), [use(1), rest]);
  assert.deepEqual(active(s, 0).shown, [false, true]);
});

// ---- Meeting a creature
const wild = (likes, me = one(), it = one(['dew'], [MOVE], { stats: { hp: 900 } }), trust = 0) =>
  match([me, one(['hush'])], it, { wild: { likes, gift: 'cake', trust } });
const trust = r => has(r.events, 'trust').map(e => [e.why, e.amount]);
test('a creature you met: gifts, leaving and inviting are only yours, and only there', () => {
  const s = wild([]);
  assert.ok(allowed(s, 0, { do: 'gift', gift: 'x' }));
  assert.equal(allowed(s, 1, { do: 'leave' }), false);
  assert.equal(allowed(match(one(), one()), 0, { do: 'leave' }), false);
  assert.equal(allowed(s, 0, { do: 'invite' }), false);
  assert.equal(allowed(match(one(), one()), 0, { do: 'invite' }), false);
  assert.equal(allowed(s, 0, { do: 'sing' }), false);
  assert.equal(allowed(s, 0, use(9)), false);
  assert.equal(allowed(s, 0, undefined), false);
  assert.deepEqual(play(s, { do: 'leave' }, use(0)).state.over, { winner: null, how: 'left' });
});

test('at 100 it always joins', () => {
  assert.equal(allowed(wild([], undefined, undefined, 100), 1, { do: 'invite' }), false, 'but it can’t invite you');
  const r = play(wild([], undefined, undefined, 100), { do: 'invite' }, use(0));
  assert.deepEqual(r.state.over, { winner: 0, how: 'joined' });
  assert.equal(has(r.events, 'move').length, 0);
});

test('trust: calm turns, the right gift once, the same move twice', () => {
  const s = wild([]);
  assert.deepEqual(trust(play(s, rest, rest)), [['calm', 10]]);
  const given = play(s, { do: 'gift', gift: 'cake' }, rest);
  assert.deepEqual(trust(given), [
    ['gift', 30],
    ['calm', 10],
  ]);
  assert.deepEqual(trust(play(given.state, { do: 'gift', gift: 'cake' }, rest)), [['calm', 10]]);
  assert.deepEqual(trust(play(s, { do: 'gift', gift: 'stone' }, rest)), [['calm', 10]]);
  const again = after(given.state, [use(0), rest]);
  assert.deepEqual(trust(play(again, use(0), rest)), [['again', -10]]);
  assert.deepEqual(trust(play(after(s, [use(0), rest]), use(0), rest)), [['again', 0]], 'never below nothing');
});

test('trust: once when its health falls below half', () => {
  const s = wild([]);
  active(s, 1).hp = 451;
  const r = play(s, use(0), rest);
  assert.deepEqual(trust(r), [['half', 25]]);
  assert.deepEqual(trust(play(after(r.state, [rest, rest]), use(0), rest)), []);
});

test('a creature that dozes gives no more trust, and one that waits ten turns goes', () => {
  const s = wild([{ when: 'no_attack' }]);
  active(s, 1).hp = 1;
  const r = play(s, use(0), rest);
  assert.deepEqual(trust(r), []);
  assert.deepEqual(r.state.over, { winner: 0, how: 'dozed' });
  let t = wild([]);
  for (let i = 0; i < 10; i++) {
    assert.equal(t.over, null);
    t = play(t, rest, rest).state;
  }
  assert.deepEqual(t.over, { winner: null, how: 'gone' });
  const last = wild([]);
  last.turn = 9;
  last.sides[0].team[1].hp = 0;
  Object.assign(active(last, 0), { hp: 1, status: 'smoulder', turns: 2 });
  assert.equal(play(last, rest, rest).state.over.how, 'dozed');
});

test('a different move each time: the same one again doesn’t count', () => {
  const me = one(['dew'], [effect({ do: 'heal', amount: 5 }), { breath: 2 }], { stats: { speed: 90 } });
  const start = wild([{ when: 'new_move', times: 2 }], me);
  const after = (...moves) => moves.reduce((s, n) => play(s, use(n), rest).state, start).wild.liked;
  assert.equal(after(0, 0), false);
  assert.equal(after(0, 1), true);
});

test('every like can be met, and only by what it says', () => {
  const quiet = effect();
  const moves = {
    healed: effect({ do: 'heal', amount: 5 }),
    shielded: effect({ do: 'shield' }),
    status_move: effect({ do: 'status', to: 'foe', status: 'soaked', turns: 2 }),
    heavy: { breath: 6 },
    light: { breath: 2 },
    kiln: { type: 'kiln', breath: 4 },
    quiet,
  };
  const names = Object.keys(moves);
  const me = one(['dew'], Object.values(moves), { stats: { speed: 90 } });
  const play_ = (like, choice, foe = rest) => trust(play(wild([like], me), choice, foe)).some(([why]) => why === 'like');
  const m = name => use(names.indexOf(name));
  for (const [like, yes, no] of [
    ['healed', [m('healed')], [m('light'), rest]],
    ['no_attack', [rest, m('quiet'), to(1)], [m('light')]],
    ['light_move', [m('light')], [m('heavy'), rest]],
    ['no_heavy', [rest, m('light')], [m('heavy')]],
    ['switched', [to(1)], [rest]],
    ['waited', [rest], [m('light')]],
    ['shielded', [m('shielded')], [m('light'), rest]],
    ['status_move', [m('status_move')], [m('healed'), rest]],
    ['any_gift', [{ do: 'gift', gift: 'x' }], [rest]],
    ['stayed', [rest, m('light')], [to(1)]],
    ['new_move', [m('light')], [rest]],
  ]) {
    for (const choice of yes) assert.ok(play_({ when: like }, choice), `${like} ${JSON.stringify(choice)}`);
    for (const choice of no) assert.ok(!play_({ when: like }, choice), `${like} not ${JSON.stringify(choice)}`);
  }
  assert.ok(play_({ when: 'move_type', type: 'kiln' }, m('kiln')));
  assert.ok(!play_({ when: 'move_type', type: 'kiln' }, m('light')));
  assert.ok(!play_({ when: 'move_type', type: 'kiln' }, rest));
  assert.ok(play_({ when: 'took_hit' }, rest, use(0)));
  assert.ok(!play_({ when: 'took_hit' }, rest));
  assert.ok(!play_({ when: 'took_hit' }, to(1), use(0)));
  assert.ok(play_({ when: 'acted_first' }, m('light'), use(0)));
  assert.ok(!play_({ when: 'acted_first' }, rest, use(0)));
  const slow = one(['dew'], [MOVE], { stats: { speed: 10 } });
  assert.ok(!trust(play(wild([{ when: 'acted_first' }], slow), use(0), use(0))).some(([why]) => why === 'like'));
});

test('a like can ask for more than once, and counts only once in all', () => {
  const likes = [{ when: 'waited', times: 2 }, { when: 'no_attack' }];
  const one_ = wild(likes.slice(0, 1));
  const r = play(one_, rest, rest);
  assert.deepEqual(trust(r), [['calm', 10]]);
  assert.deepEqual(trust(play(r.state, rest, rest)), [
    ['like', 35],
    ['calm', 10],
  ]);
  assert.deepEqual(trust(play(wild([likes[1], likes[1]]), rest, rest)), [
    ['like', 35],
    ['calm', 10],
  ]);
});

// ---- Exactly what is told, in order
const status = (status, turns = 3) => ({ do: 'status', to: 'foe', status, turns });
const HUGE = { stats: { hp: 900 } };
test('the words of the rules', () => {
  assert.deepEqual(DIAL, ['dew', 'bloom', 'blaze', 'kiln', 'gloam', 'hush']);
  assert.deepEqual(LEAVES, { dew: 'soaked', bloom: 'tangled', blaze: 'dazzled', kiln: 'smoulder', gloam: 'muddled', hush: 'drowsy' });
  assert.deepEqual(STATUSES, Object.values(LEAVES));
  assert.deepEqual(EFFECTS, ['status', 'heal', 'drain', 'breath', 'shield', 'charge', 'cleanse', 'tire']);
});

test('a match begins with nothing decided', () => {
  const s = match(one(), one());
  assert.deepEqual([s.turn, s.seed, s.need, s.over, s.wild], [0, 7, [false, false], null, null]);
  assert.deepEqual(active(s, 0).shown, [false]);
  assert.deepEqual(wild([{ when: 'waited' }]).wild, {
    likes: [{ when: 'waited' }],
    gift: 'cake',
    trust: 0,
    liked: false,
    half: false,
    gifted: false,
    counts: [0],
  });
});

test('what may be chosen: every move, everyone else awake, and waiting', () => {
  const s = match([one(['dew'], [MOVE, MOVE]), one(), one()], one());
  assert.deepEqual(choices(s, 0), [use(0), use(1), to(1), to(2), rest]);
  s.sides[0].team[1].hp = 0;
  assert.deepEqual(choices(s, 0), [use(0), use(1), to(2), rest]);
  for (const n of [0, 1, 3]) assert.equal(allowed(s, 0, to(n)), false, `${n}`);
  s.need = [false, true];
  assert.equal(allowed(s, 0, rest), false);
  assert.equal(allowed(s, 0, null), true);
  s.need = [true, false];
  assert.deepEqual([choices(s, 0), choices(s, 1)], [[to(2)], [null]]);
});

test('luck: the same dice everywhere, from the seed alone', () => {
  const hits = [];
  const s = match(one(['dew'], [{}], { stats: { might: 6e7 } }), one(['dew'], [{}], { stats: { hp: 1e9 } }));
  let now = s;
  for (let i = 0; i < 4; i++) {
    const r = play(now, use(0), rest);
    now = r.state;
    now.sides[0].team[0].breath = 10;
    hits.push(hurtBy(r.events, 1));
  }
  assert.deepEqual([...hits, now.seed], [10044360, 10097428, 11063614, 10770174, 3031295963]); // 0.24 × 40 × 1.1 × a million, 5% either way
});

test('a hit, told from start to end', () => {
  const s = match(
    one(['hush'], [{ id: 'chime', type: 'hush', effects: [{ do: 'breath', to: 'foe', amount: -4 }, { do: 'shield' }, { do: 'charge' }] }], {
      name: 'a',
    }),
    one(['dew'], [{ id: 'splash', effects: [{ do: 'heal', to: 'self', amount: 5 }] }], { name: 'b', ...HUGE }),
  );
  active(s, 1).hp = 890;
  assert.deepEqual(play(s, use(0), use(0)).events, [
    { type: 'move', side: 1, move: 'splash', again: false },
    { type: 'hurt', side: 0, amount: 8, hp: 92, how: 'hit', strength: 'weak', move: 'dew' },
    { type: 'heal', side: 1, amount: 10, hp: 900 },
    { type: 'move', side: 0, move: 'chime', again: false },
    { type: 'hurt', side: 1, amount: 15, hp: 885, how: 'hit', strength: 'strong', move: 'hush' },
    { type: 'status', side: 1, status: 'drowsy' },
    { type: 'breath', side: 1, amount: -4 },
    { type: 'shield', side: 0 },
    { type: 'charge', side: 0 },
  ]);
});

test('swaps, waits, gifts and the end, told from start to end', () => {
  const chime = { id: 't', hook: 'enter', effects: [{ do: 'breath', to: 'self', amount: -1 }] };
  const s = match([one(), one(['hush'], [MOVE], { trait: chime })], one());
  assert.deepEqual(play(s, to(1), rest).events, [
    { type: 'leaves', side: 0, creature: 'dew' },
    { type: 'enters', side: 0, creature: 'hush' },
    { type: 'trait', side: 0, trait: 't' },
    { type: 'breath', side: 0, amount: -1 },
    { type: 'rest', side: 1 },
  ]);
  const w = wild([]);
  const told = play(w, { do: 'gift', gift: 'cake' }, rest).events;
  assert.deepEqual(
    told.filter(e => e.type !== 'rest'),
    [
      { type: 'gift', gift: 'cake', liked: true },
      { type: 'trust', amount: 30, trust: 30, why: 'gift' },
      { type: 'trust', amount: 10, trust: 40, why: 'calm' },
    ],
  );
  assert.deepEqual(play(w, { do: 'leave' }, rest).events, [{ type: 'over', winner: null, how: 'left' }]);
  const ill = match(one(), one());
  Object.assign(active(ill, 0), { hp: 50, status: 'smoulder', turns: 1 });
  assert.deepEqual(play(ill, rest, rest).events.slice(2), [
    { type: 'hurt', side: 0, amount: 6, hp: 44, how: 'smoulder' },
    { type: 'clear', side: 0, status: 'smoulder' },
  ]);
});

test('once a match is decided the turn does not go on', () => {
  const s = match(one(['dew'], [{ power: 85 }]), one());
  Object.assign(active(s, 0), { status: 'smoulder', turns: 3 });
  active(s, 1).hp = 1;
  const r = play(s, use(0), rest);
  assert.equal(active(r.state, 0).hp, 100);
  assert.equal(active(r.state, 0).breath, 8);
  const w = wild([], undefined, undefined, 100);
  Object.assign(active(w, 0), { status: 'smoulder', turns: 3 });
  assert.deepEqual(play(w, { do: 'invite' }, rest).events, [{ type: 'over', winner: 0, how: 'joined' }]);
});

test('someone already dozing takes nothing and gets nothing', () => {
  const s = match(
    [
      one(
        ['dew'],
        [
          {
            type: 'bloom',
            effects: [
              { do: 'shield', to: 'foe' },
              { do: 'breath', to: 'foe', amount: 1 },
            ],
          },
        ],
        { stats: { speed: 10 } },
      ),
    ],
    [one(['kiln'], [{ breath: 6, power: 0 }]), one()],
  );
  active(s, 0).charged = true;
  Object.assign(active(s, 1), { hp: 1, breath: 4 });
  const r = play(s, use(0), use(0));
  assert.deepEqual(
    r.events.map(e => e.type),
    ['move', 'hurt', 'dozes', 'move'],
  );
  assert.equal(active(r.state, 0).charged, true);
  assert.equal(active(r.state, 1).shield, false);
});

test('dozing ends a trouble with nothing more to say, and no trait speaks', () => {
  const s = match([one(['dew'], [MOVE], { trait: { id: 't', hook: 'turn', effects: [] } }), one()], one());
  Object.assign(active(s, 0), { hp: 3, status: 'smoulder', turns: 1 });
  assert.deepEqual(play(s, rest, rest).events.slice(2), [
    { type: 'hurt', side: 0, amount: 3, hp: 0, how: 'smoulder' },
    { type: 'dozes', side: 0, creature: 'dew' },
  ]);
  const calm = play(match(one(), one()), rest, rest).state;
  assert.equal(active(calm, 0).turns, 0);
});

test('a strong hit marks either side, unless its trait won’t have it', () => {
  const trait = immune => ({ id: 't', hook: 'enter', effects: [], immune });
  const by = immune => play(match(one(['bloom'], [MOVE], { trait: trait(immune) }), one(['dew'], [{}])), rest, use(0));
  assert.equal(active(by().state, 0).status, 'soaked');
  assert.deepEqual(has(by(['soaked']).events, 'immune'), [{ type: 'immune', side: 0, status: 'soaked' }]);
  assert.equal(active(by(['drowsy']).state, 0).status, 'soaked');
});

test('low means under half: not at it, and not above', () => {
  const by = amount =>
    has(
      play(
        match(
          one(['dew'], [MOVE], { trait: { id: 't', hook: 'low', effects: [] } }),
          one(['dew'], [effect({ do: 'tire', to: 'foe', amount })]),
        ),
        rest,
        use(0),
      ).events,
      'trait',
    ).length;
  assert.deepEqual([10, 40, 50, 51].map(by), [0, 0, 0, 1]);
});

test('trust: exactly half is not below half, and only your own repeats count', () => {
  const tire = amount => one(['dew'], [effect({ do: 'tire', to: 'foe', amount }), MOVE]);
  const half = amount => trust(play(wild([], tire(amount), one()), use(0), rest));
  assert.deepEqual(half(50), [['calm', 10]]);
  assert.deepEqual(half(51), [
    ['half', 25],
    ['calm', 10],
  ]);
  const fast = () => one(['dew'], [{ breath: 1 }], { stats: { hp: 900, speed: 90 } });
  const s = play(wild([], one(['dew'], [{ breath: 1 }, { breath: 1 }], HUGE), fast()), use(0), use(0)).state;
  s.wild.trust = 50;
  assert.deepEqual(trust(play(s, use(1), use(0))), []);
  const mine = play(s, use(1), rest).state;
  assert.deepEqual(trust(play(mine, use(1), use(0))), [['again', -10]]);
});

test('likes look at the whole move, and at hits that were taken standing', () => {
  const both = effect({ do: 'heal', amount: 5 }, status('soaked'));
  const liked = (when, move, foe = rest, me = {}) =>
    trust(
      play(
        wild(
          [{ when }],
          Object.assign(one(['dew'], [move], { stats: { speed: 90 } }), me),
          one(['dew'], [MOVE, effect(status('soaked'))], HUGE),
        ),
        use(0),
        foe,
      ),
    ).some(([why]) => why === 'like');
  for (const when of ['healed', 'status_move']) assert.equal(liked(when, both), true, when);
  assert.equal(liked('shielded', both), false);
  assert.equal(liked('healed', effect(status('soaked'))), false);
  assert.equal(liked('status_move', effect({ do: 'heal', amount: 5 })), false);
  assert.equal(liked('took_hit', MOVE), false, 'giving one is not taking one');
  assert.equal(liked('took_hit', { breath: 6 }, rest, { breath: 4 }), false, 'nor is overreaching');
  assert.equal(liked('took_hit', MOVE, use(0)), true);
  assert.equal(liked('took_hit', MOVE, use(1)), false);
  assert.equal(liked('took_hit', MOVE, use(0), { hp: 1 }), false, 'nor is dozing');
});

test('blow: everything that makes a hit larger or smaller', () => {
  const me = one(['dew'], [MOVE], { level: 21, stats: { might: 90 } });
  const foe = one(['gloam', 'kiln'], [MOVE], { stats: { guard: 45 } });
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
  const plain = 0.24 * 40 * 2 * 2;
  near(blow(me, foe, MOVE), plain * 0.75 * 1.1);
  near(blow(me, foe, { ...MOVE, type: 'kiln' }), plain * 1.4);
  near(blow({ ...me, status: 'dazzled' }, foe, { ...MOVE, type: 'kiln' }), plain * 1.4 * 0.7);
  near(blow({ ...me, charged: true }, { ...foe, shield: true }, { ...MOVE, type: 'kiln' }), plain * 1.4 * 1.5 * 0.5);
});
