import { test } from 'node:test';
import assert from 'node:assert/strict';
import { active, beginMatch, blow, choices, makeFighter, play } from '../src/battle.js';
import { MINDS, ahead, decide, settleOn, standing_, view, worth } from '../src/minds.js';
import { dice } from '../testlib/balance.js';

const move = more => ({ id: more.id ?? more.type, type: 'dew', power: 60, breath: 4, priority: 0, effects: [], ...more });
const use = n => ({ do: 'move', n });
const rest = { do: 'rest' };
const one = (types, moves, more = {}) =>
  makeFighter({ creature: types[0], types, level: 5, stats: { hp: 70, might: 60, guard: 60, speed: 60, ...more }, moves: moves.map(move) });
const match = (a, b) => beginMatch({ teams: [a, b], seed: 5 }).state;
const zero = () => 0;
const often = (s, side, mind, habits) => {
  const pick = dice(3);
  const seen = {};
  for (let i = 0; i < 200; i++) {
    const c = JSON.stringify(decide(view(s, side, pick), side, mind, pick, habits));
    seen[c] = (seen[c] ?? 0) + 1;
  }
  return seen;
};

test('an opponent never sees moves you have not shown, nor the luck to come', () => {
  const hers = [{ id: 'a', type: 'dew' }];
  const build = secret => match([one(['bloom'], [{ id: 'known', type: 'bloom' }, secret])], [one(['kiln'], hers)]);
  const one_ = build({ id: 'x', type: 'dew', power: 85, breath: 1 });
  const two = build({ id: 'y', type: 'gloam', power: 10, effects: [{ do: 'shield' }] });
  for (const s of [one_, two]) active(s, 0).shown[0] = true;
  for (const s of [one_, two]) {
    const seen = view(s, 1, zero);
    assert.deepEqual(
      active(seen, 0).moves.map(m => m.id),
      ['known', null],
    );
    assert.equal(seen.seed, 0);
    assert.equal(active(seen, 0).last, null);
    assert.ok(!JSON.stringify(seen).includes('"x"'));
  }
  for (const mind of MINDS) assert.deepEqual(often(one_, 1, mind), often(two, 1, mind), mind);
  const all = match([one(['bloom'], [{ id: 'known' }])], [one(['kiln'], hers)]);
  active(all, 0).shown[0] = true;
  assert.deepEqual(
    active(view(all, 1, zero), 0).moves.map(m => m.id),
    ['known'],
  );
});

test('one thing to do is done', () => {
  const s = match([one(['dew'], [{}])], [one(['dew'], [{}])]);
  s.need = [true, false];
  assert.equal(decide(s, 1, 'hard', zero), null);
});

test('gentle: any move that isn’t weak and that it can afford, otherwise it waits', () => {
  const s = match(
    [one(['dew'], [{ id: 'even', type: 'blaze' }, { id: 'weak' }, { id: 'quiet', power: 0 }, { id: 'dear', type: 'blaze', breath: 6 }])],
    [one(['hush'], [{}])],
  );
  active(s, 0).breath = 5;
  assert.deepEqual(
    Object.keys(often(s, 0, 'gentle')).sort(),
    [use(0), use(2)].map(c => JSON.stringify(c)),
  ); // Dew is weak against Hush, Blaze even
  active(s, 0).breath = 0;
  assert.deepEqual(decide(s, 0, 'gentle', zero), rest);
  s.sides[0].team.push(one(['dew'], [{}]));
  s.need = [true, false];
  s.sides[0].team.push(one(['dew'], [{}]));
  assert.deepEqual(decide(s, 0, 'gentle', zero), { do: 'switch', to: 1 });
});

test('gentle leaves weak moves alone', () => {
  const s = match([one(['dew'], [{ type: 'dew' }, { type: 'gloam' }])], [one(['hush'], [{}])]); // Dew is weak against Hush, Gloam strong
  assert.deepEqual(Object.keys(often(s, 0, 'gentle')), [JSON.stringify(use(1))]);
});

test('normal and hard send in the one that stands best', () => {
  const s = match(
    [one(['dew'], [{}]), one(['kiln'], [{ type: 'kiln' }]), one(['hush'], [{ type: 'hush' }]), one(['hush'], [{ type: 'hush', power: 0 }])],
    [one(['dew'], [{}])],
  );
  s.need = [true, false];
  for (const mind of ['normal', 'hard']) assert.deepEqual(decide(s, 0, mind, zero), { do: 'switch', to: 2 });
});

test('normal: takes the knock-out, avoids weak moves, waits when out of Breath', () => {
  const s = match(
    [
      one(
        ['dew'],
        [
          { id: 'big', power: 85, breath: 6 },
          { id: 'small', power: 40, breath: 2 },
          { id: 'weak', type: 'blaze', power: 85, breath: 6 },
        ],
      ),
    ],
    [one(['dew'], [{}])],
  );
  assert.ok(!(JSON.stringify(use(2)) in often(s, 0, 'normal')));
  active(s, 1).hp = 5;
  assert.ok(often(s, 0, 'normal')[JSON.stringify(use(1))] > 60);
  active(s, 1).hp = 70;
  active(s, 0).breath = 1;
  assert.ok(JSON.stringify(rest) in often(s, 0, 'normal'));
});

test('normal: a status, a shield, a charge or healing when it helps', () => {
  const quiet = (...effects) => ({ id: effects[0].do, power: 0, breath: 2, effects });
  const poke = { id: 'poke', power: 10, breath: 2 };
  const picks = (effect, set, habits) => {
    const s = match([one(['dew'], [quiet(effect), poke])], [one(['dew'], [{}])]);
    set(active(s, 0), active(s, 1));
    return often(s, 0, 'normal', habits)[JSON.stringify(use(0))] ?? 0;
  };
  const foe = { do: 'status', to: 'foe', status: 'soaked', turns: 2 };
  assert.ok(picks(foe, () => {}, ['trickster']) === 200);
  assert.ok(
    picks(foe, (_, it) => {
      it.status = 'soaked';
    }) < 200,
  );
  assert.ok(picks({ ...foe, to: 'self' }, () => {}) < 200);
  assert.ok(
    picks({ do: 'heal', amount: 40 }, me => {
      me.hp = 20;
    }) === 200,
  );
  assert.ok(
    picks({ do: 'shield' }, () => {}) >
      picks({ do: 'shield' }, me => {
        me.shield = true;
      }) -
        200,
  );
  assert.ok(picks({ do: 'charge' }, () => {}) > 0);
  assert.ok(
    picks({ do: 'charge' }, me => {
      me.charged = true;
    }) < 200,
  );
  assert.ok(picks({ do: 'cleanse' }, () => {}) < 200);
});

test('habits: a careful one overreaches less, a restless one switches more', () => {
  const s = match(
    [
      one(
        ['dew'],
        [
          { id: 'big', power: 85, breath: 6 },
          { id: 'small', power: 60, breath: 4 },
        ],
      ),
      one(['dew'], [{ power: 85 }]),
    ],
    [one(['dew'], [{}])],
  );
  active(s, 0).breath = 4;
  const count = (habits, c) => often(s, 0, 'normal', habits)[JSON.stringify(c)] ?? 0;
  assert.ok(count(['careful'], use(0)) <= count([], use(0)));
  assert.ok(count(['restless'], { do: 'switch', to: 1 }) >= count([], { do: 'switch', to: 1 }));
  active(s, 1).shield = active(s, 0).charged = true;
  assert.ok(choices(s, 0).some(c => JSON.stringify(c) === JSON.stringify(decide(s, 0, 'normal', zero))));
});

test('a table of choices is settled the way it should be', () => {
  const rps = settleOn(
    [
      [0, -1, 1],
      [1, 0, -1],
      [-1, 1, 0],
    ],
    3000,
  );
  for (const share of rps.mix) assert.ok(Math.abs(share - 1 / 3) < 0.05);
  assert.ok(Math.abs(rps.value) < 0.05);
  const clear = settleOn(
    [
      [1, 2],
      [3, 4],
    ],
    200,
  );
  assert.ok(clear.mix[1] > 0.98);
  assert.ok(Math.abs(clear.value - 3) < 0.05);
});

test('hard sees a finish, from either side, and looks past creatures that doze', () => {
  const strong = () =>
    one(
      ['dew'],
      [
        { id: 'hit', power: 85, breath: 2 },
        { id: 'nothing', power: 0, breath: 2 },
      ],
    );
  const s = match([strong(), strong()], [strong(), strong()]);
  active(s, 0).hp = active(s, 1).hp = 3;
  active(s, 0).status = 'soaked';
  active(s, 1).shield = true;
  assert.ok(often(s, 0, 'hard')[JSON.stringify({ do: 'switch', to: 1 })] > 100, 'the slow one gets out of the way');
  const last = match([strong()], [strong()]);
  active(last, 1).hp = 1;
  assert.ok(often(last, 0, 'hard')[JSON.stringify(use(0))] > 150);
  assert.ok(
    choices(s, 0).some(c => JSON.stringify(c) === JSON.stringify(decide(s, 0, 'hard', () => 999.9999))),
    'even at the edge of its dice',
  );
});

test('every match of the simulation ends', () => {
  const pick = dice(5);
  let s = match([one(['dew'], [{}])], [one(['hush'], [{ type: 'hush' }])]);
  while (!s.over) s = play(s, decide(s, 0, 'normal', pick), decide(s, 1, 'normal', pick)).state;
  assert.ok(s.turn < 30);
});

// ---- Exact numbers
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why ?? ''} ${a}, not ${b}`);
const to = n => ({ do: 'switch', to: n });
test('the three opponents, and what a guess looks like', () => {
  assert.deepEqual(MINDS, ['gentle', 'normal', 'hard']);
  const s = match([one(['bloom', 'dew'], [{ id: 'a', type: 'bloom' }, {}])], [one(['kiln'], [{}])]);
  const seen = active(view(s, 1, zero), 0);
  const guess = type => ({ id: null, type, power: 50, breath: 3, priority: 0, effects: [] });
  assert.deepEqual(seen.moves, [guess('bloom'), guess('dew')]);
  assert.deepEqual(seen.shown, [true, true]);
});

test('gentle spends its last Breath but does not overreach', () => {
  const s = match([one(['dew'], [{ breath: 4, type: 'blaze' }])], [one(['hush'], [{}])]);
  active(s, 0).breath = 4;
  assert.deepEqual(decide(s, 0, 'gentle', zero), use(0));
  active(s, 0).breath = 2;
  assert.deepEqual(decide(s, 0, 'gentle', zero), rest);
  s.sides[0].team.push(one(['dew'], [{}]));
  assert.deepEqual(decide(s, 0, 'gentle', zero), rest);
});

test('who is sent in: best hours, then health, then the first', () => {
  const sent = (...team) => {
    const s = match([one(['dew'], [{}]), ...team], [one(['dew', 'hush'], [{}])]);
    s.need = [true, false];
    return decide(s, 0, 'normal', zero).to;
  };
  const by = (types, moves, hp = 70) =>
    Object.assign(
      one(
        types,
        moves.map(m => ({ type: types[0], ...m })),
      ),
      { hp },
    );
  assert.equal(sent(by(['kiln'], [{}]), by(['kiln'], [{}])), 1, 'the first of two alike');
  assert.equal(sent(by(['kiln'], [{}], 30), by(['kiln'], [{}], 40)), 2);
  assert.equal(
    sent(by(['kiln'], [{ type: 'bloom' }, { type: 'blaze' }]), by(['kiln'], [{ type: 'gloam' }, { type: 'blaze' }])),
    2,
    'its best move counts',
  );
  assert.equal(sent(by(['kiln'], [{}], 70), by(['bloom'], [{ type: 'kiln' }], 70)), 1, 'and the best against it');
  assert.equal(sent(by(['kiln'], [{ type: 'blaze' }]), by(['kiln'], [{ type: 'gloam' }, { type: 'bloom' }])), 2, 'its worst does not');
  assert.equal(sent(by(['kiln', 'blaze'], [{ type: 'kiln' }]), by(['kiln'], [{ type: 'kiln' }])), 2, 'nor what is weak against it');
  assert.equal(sent(by(['kiln'], [{ type: 'gloam', power: 0 }]), by(['kiln'], [{ type: 'bloom' }])), 2, 'a quiet move is no hour');
});

test('normal: what each choice is worth', () => {
  const heal = { do: 'heal', amount: 40 };
  const s = match(
    [
      one(
        ['dew'],
        [
          { power: 40, breath: 2, type: 'blaze' },
          { power: 40, breath: 6 },
          { power: 0, effects: [heal] },
          { power: 0, effects: [{ do: 'shield' }] },
          { power: 0, effects: [{ do: 'charge' }] },
          { power: 0, effects: [{ do: 'status', to: 'foe', status: 'soaked', turns: 2 }] },
          { power: 0, effects: [{ do: 'status', to: 'self', status: 'soaked', turns: 2 }] },
          { power: 0, effects: [{ do: 'tire', amount: 5 }] },
        ],
      ),
      one(['kiln'], [{ type: 'kiln' }]),
    ],
    [one(['hush'], [{}])],
  );
  const me = active(s, 0);
  const foe = active(s, 1);
  const w = (c, habits = []) => worth(s, 0, c, habits);
  const hit = n => blow(me, foe, me.moves[n]) / foe.max;
  near(w(rest), 0);
  me.breath = 3;
  near(w(rest), 0);
  me.breath = 2;
  near(w(rest), 25);
  me.breath = 5;
  near(w(use(0)), hit(0) * 100 - 2, 'a plain hit');
  near(w(use(1)), hit(1) * 100 - 6 - 30 - 12, 'weak and one short');
  near(w(use(1), ['careful']), hit(1) * 100 - 6 - 30 - 25);
  me.breath = 10;
  near(w(use(1)), hit(1) * 100 - 36);
  foe.hp = foe.max / 10;
  near(w(use(0)), 10 + 50 - 2, 'enough to finish it');
  foe.hp = blow(me, foe, me.moves[0]);
  near(w(use(0)), hit(0) * 100 + 48, 'just enough');
  foe.hp = foe.max;
  near(w(use(2)), -4);
  me.hp = me.max * 0.9;
  near(w(use(2)), 10 - 4);
  me.hp = me.max / 10;
  near(w(use(2)), 40 - 4);
  me.hp = me.max;
  near(w(use(3)), 11);
  me.shield = true;
  near(w(use(3)), -4);
  near(w(use(4)), 11);
  me.charged = true;
  near(w(use(4)), -4);
  me.shield = me.charged = false;
  near(w(use(5)), 16);
  near(w(use(5), ['trickster']), 31);
  near(w(use(6)), -4);
  near(w(use(6), ['trickster']), -4);
  near(w(use(7)), -4);
  foe.status = 'soaked';
  near(w(use(5), ['trickster']), -4);
  me.moves = [me.moves[0]];
  me.hp = me.max / 2;
  near(w(to(1)), (1.4 - 0.75 + 0.5 - (1 - 1.4 + 0.25)) * 30 - 10, 'a swap');
  near(w(to(1), ['restless']), (1.4 - 0.75 + 0.5 - (1 - 1.4 + 0.25)) * 30 + 5);
});

test('normal picks between the best two, if they are close', () => {
  const quiet = effects => ({ power: 0, breath: 0, effects });
  const near_ = moves => {
    const s = match([one(['dew'], moves)], [one(['dew'], [{}])]);
    const asked = [];
    const got = decide(s, 0, 'normal', n => {
      asked.push(n);
      return n - 1;
    });
    return [...asked, got.n ?? got.do];
  };
  const shield = { do: 'shield' };
  const charge = { do: 'charge' };
  assert.deepEqual(near_([quiet([shield])]), [1, 0], 'fifteen apart is not close');
  assert.deepEqual(near_([quiet([]), quiet([shield]), quiet([shield, charge])]), [1, 2], 'the best comes first');
  assert.deepEqual(near_([quiet([shield]), quiet([charge]), quiet([shield])]), [2, 1], 'two at most');
});

test('hard: how a position stands', () => {
  const s = match([one(['dew'], [{}]), one(['hush'], [{}])], [one(['kiln', 'dew'], [{}])]);
  const a = active(s, 0);
  const b = active(s, 1);
  const stands = side => standing_(s, side);
  const full = 0.4 + 1 + 0.12;
  near(stands(0), full + (1 - 1) * 0.12, 'even hours');
  near(stands(1), -stands(0));
  b.types = ['gloam', 'dew'];
  near(stands(0), full + (0.75 - 1.4) * 0.12);
  b.types = ['bloom', 'hush'];
  near(stands(0), full + (1.4 - 1.4) * 0.12, 'its best hour counts');
  b.types = ['dew'];
  a.breath = 5;
  near(stands(0), full - 0.06);
  a.status = 'soaked';
  near(stands(0), full - 0.13);
  a.shield = true;
  near(stands(0), full - 0.05);
  a.charged = true;
  near(stands(0), full - 0.05);
  a.shield = false;
  near(stands(0), full - 0.05);
  Object.assign(a, { breath: 10, status: null, charged: false });
  b.types = ['bloom'];
  near(stands(0), full + (1.4 - 0.75) * 0.12);
  a.hp = 0;
  near(stands(0), 0, 'nobody meets a sleeper');
  a.hp = a.max;
  b.hp = 0;
  near(stands(0), 2 * full + 2);
  near(stands(1), -2 * full - 2);
});

test('hard looks as many turns on as it says', () => {
  const s = match([one(['dew'], [{ breath: 13 }])], [one(['dew'], [{ breath: 13 }])]);
  active(s, 0).breath = 0;
  assert.deepEqual(
    [1, 2].map(depth => ahead(s, 0, depth, 40).value.toFixed(3)),
    ['-0.060', '0.000'],
  );
  assert.equal(ahead(s, 1, 1, 40).value.toFixed(3), '0.060');
  assert.deepEqual(ahead(s, 0, 1, 40).mix, [1]);
  const end = match([one(['dew'], [{ power: 85 }])], [one(['dew'], [{}])]);
  active(end, 1).hp = 1;
  const { mix, value } = ahead(end, 0, 2, 400);
  assert.deepEqual(mix, [1, 0]);
  assert.ok(value > 2);
});

test('hard follows its mix to the letter', () => {
  const s = match([one(['dew'], [{ power: 0 }, { power: 85 }])], [one(['dew'], [{}])]);
  active(s, 1).hp = 1;
  const { mix } = ahead(s, 0, 2, 400);
  assert.equal(mix[0], 1 / 400);
  assert.deepEqual(
    decide(s, 0, 'hard', () => 2.4),
    use(0),
  );
  assert.deepEqual(
    decide(s, 0, 'hard', () => 2.5),
    use(1),
  );
});
