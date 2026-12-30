import { test } from 'node:test';
import assert from 'node:assert/strict';
import { active, beginMatch, choices, makeFighter, play } from '../src/battle.js';
import { MINDS, decide, settleOn, view } from '../src/minds.js';
import { contest, dice, fairness, pool } from '../scripts/balance.mjs';
import { base } from '../testlib/base.js';

const move = more => ({ id: more.id ?? more.type, type: 'dew', power: 60, breath: 4, priority: 0, effects: [], ...more }), use = n => ({ do: 'move', n }), rest = { do: 'rest' };
const one = (types, moves, more = {}) => makeFighter({ creature: types[0], types, level: 5, stats: { hp: 70, might: 60, guard: 60, speed: 60, ...more }, moves: moves.map(move) });
const match = (a, b) => beginMatch({ teams: [a, b], seed: 5 }).state, zero = () => 0;
const often = (s, side, mind, habits) => { const pick = dice(3), seen = {}; for (let i = 0; i < 200; i++) { const c = JSON.stringify(decide(view(s, side, pick), side, mind, pick, habits)); seen[c] = (seen[c] ?? 0) + 1; } return seen; };

test('an opponent never sees moves you have not shown, nor the luck to come', () => {
  const hers = [{ id: 'a', type: 'dew' }], build = secret => match([one(['bloom'], [{ id: 'known', type: 'bloom' }, secret])], [one(['kiln'], hers)]);
  const one_ = build({ id: 'x', type: 'dew', power: 85, breath: 1 }), two = build({ id: 'y', type: 'gloam', power: 10, effects: [{ do: 'shield' }] }); for (const s of [one_, two]) active(s, 0).shown[0] = true;
  for (const s of [one_, two]) { const seen = view(s, 1, zero); assert.deepEqual(active(seen, 0).moves.map(m => m.id), ['known', null]); assert.equal(seen.seed, 0); assert.equal(active(seen, 0).last, null); assert.ok(!JSON.stringify(seen).includes('"x"')); }
  for (const mind of MINDS) assert.deepEqual(often(one_, 1, mind), often(two, 1, mind), mind);
  const all = match([one(['bloom'], [{ id: 'known' }])], [one(['kiln'], hers)]); active(all, 0).shown[0] = true; assert.deepEqual(active(view(all, 1, zero), 0).moves.map(m => m.id), ['known']);
});
test('one thing to do is done', () => { const s = match([one(['dew'], [{}])], [one(['dew'], [{}])]); s.need = [true, false]; assert.equal(decide(s, 1, 'hard', zero), null); });
test('gentle: any move that isn’t weak and that it can afford, otherwise it waits', () => {
  const s = match([one(['dew'], [{ id: 'even', type: 'blaze' }, { id: 'weak' }, { id: 'quiet', power: 0 }, { id: 'dear', type: 'blaze', breath: 6 }])], [one(['hush'], [{}])]); active(s, 0).breath = 5;
  assert.deepEqual(Object.keys(often(s, 0, 'gentle')).sort(), [use(0), use(2)].map(c => JSON.stringify(c)));      // Dew is weak against Hush, Blaze even
  active(s, 0).breath = 0; assert.deepEqual(decide(s, 0, 'gentle', zero), rest); s.sides[0].team.push(one(['dew'], [{}])); s.need = [true, false]; s.sides[0].team.push(one(['dew'], [{}])); assert.deepEqual(decide(s, 0, 'gentle', zero), { do: 'switch', to: 1 });
});
test('gentle leaves weak moves alone', () => {
  const s = match([one(['dew'], [{ type: 'dew' }, { type: 'gloam' }])], [one(['hush'], [{}])]);      // Dew is weak against Hush, Gloam strong
  assert.deepEqual(Object.keys(often(s, 0, 'gentle')), [JSON.stringify(use(1))]);
});
test('normal and hard send in the one that stands best', () => {
  const s = match([one(['dew'], [{}]), one(['kiln'], [{ type: 'kiln' }]), one(['hush'], [{ type: 'hush' }]), one(['hush'], [{ type: 'hush', power: 0 }])], [one(['dew'], [{}])]); s.need = [true, false];
  for (const mind of ['normal', 'hard']) assert.deepEqual(decide(s, 0, mind, zero), { do: 'switch', to: 2 });
});
test('normal: takes the knock-out, avoids weak moves, waits when out of Breath', () => {
  const s = match([one(['dew'], [{ id: 'big', power: 85, breath: 6 }, { id: 'small', power: 40, breath: 2 }, { id: 'weak', type: 'blaze', power: 85, breath: 6 }])], [one(['dew'], [{}])]);
  assert.ok(!(JSON.stringify(use(2)) in often(s, 0, 'normal'))); active(s, 1).hp = 5; assert.ok(often(s, 0, 'normal')[JSON.stringify(use(1))] > 60);
  active(s, 1).hp = 70; active(s, 0).breath = 1; assert.ok(JSON.stringify(rest) in often(s, 0, 'normal'));
});
test('normal: a status, a shield, a charge or healing when it helps', () => {
  const quiet = (...effects) => ({ id: effects[0].do, power: 0, breath: 2, effects }), poke = { id: 'poke', power: 10, breath: 2 };
  const picks = (effect, set, habits) => { const s = match([one(['dew'], [quiet(effect), poke])], [one(['dew'], [{}])]); set(active(s, 0), active(s, 1)); return often(s, 0, 'normal', habits)[JSON.stringify(use(0))] ?? 0; };
  const foe = { do: 'status', to: 'foe', status: 'soaked', turns: 2 };
  assert.ok(picks(foe, () => {}, ['trickster']) === 200); assert.ok(picks(foe, (_, it) => { it.status = 'soaked'; }) < 200); assert.ok(picks({ ...foe, to: 'self' }, () => {}) < 200);
  assert.ok(picks({ do: 'heal', amount: 40 }, me => { me.hp = 20; }) === 200); assert.ok(picks({ do: 'shield' }, () => {}) > picks({ do: 'shield' }, me => { me.shield = true; }) - 200);
  assert.ok(picks({ do: 'charge' }, () => {}) > 0); assert.ok(picks({ do: 'charge' }, me => { me.charged = true; }) < 200); assert.ok(picks({ do: 'cleanse' }, () => {}) < 200);
});
test('habits: a careful one overreaches less, a restless one switches more', () => {
  const s = match([one(['dew'], [{ id: 'big', power: 85, breath: 6 }, { id: 'small', power: 60, breath: 4 }]), one(['dew'], [{ power: 85 }])], [one(['dew'], [{}])]); active(s, 0).breath = 4;
  const count = (habits, c) => often(s, 0, 'normal', habits)[JSON.stringify(c)] ?? 0;
  assert.ok(count(['careful'], use(0)) <= count([], use(0))); assert.ok(count(['restless'], { do: 'switch', to: 1 }) >= count([], { do: 'switch', to: 1 }));
  active(s, 1).shield = active(s, 0).charged = true; assert.ok(choices(s, 0).some(c => JSON.stringify(c) === JSON.stringify(decide(s, 0, 'normal', zero))));
});
test('a table of choices is settled the way it should be', () => {
  const rps = settleOn([[0, -1, 1], [1, 0, -1], [-1, 1, 0]], 3000); for (const share of rps.mix) assert.ok(Math.abs(share - 1 / 3) < 0.05); assert.ok(Math.abs(rps.value) < 0.05);
  const clear = settleOn([[1, 2], [3, 4]], 200); assert.ok(clear.mix[1] > 0.98); assert.ok(Math.abs(clear.value - 3) < 0.05);
});
test('hard sees a finish, from either side, and looks past creatures that doze', () => {
  const strong = () => one(['dew'], [{ id: 'hit', power: 85, breath: 2 }, { id: 'nothing', power: 0, breath: 2 }]), s = match([strong(), strong()], [strong(), strong()]); active(s, 0).hp = active(s, 1).hp = 3; active(s, 0).status = 'soaked'; active(s, 1).shield = true;
  assert.ok(often(s, 0, 'hard')[JSON.stringify({ do: 'switch', to: 1 })] > 100, 'the slow one gets out of the way');
  const last = match([strong()], [strong()]); active(last, 1).hp = 1; assert.ok(often(last, 0, 'hard')[JSON.stringify(use(0))] > 150);
  assert.ok(choices(s, 0).some(c => JSON.stringify(c) === JSON.stringify(decide(s, 0, 'hard', () => 999.9999))), 'even at the edge of its dice');
});

const { content } = base();
test('better minds win more', () => {
  const pick = dice(11), ids = pool(content, 20), draw = () => { const left = [...ids]; return [0, 1, 2].map(() => left.splice(pick(left.length), 1)[0]); };
  const share = (a, b, n) => { let won = 0; for (let i = 0; i < n; i++) { const teams = [draw(), draw()]; won += contest(content, teams, 20, pick, [a, b]).share + 1 - contest(content, teams, 20, pick, [b, a]).share; } return won / n / 2; };
  assert.ok(share('normal', 'gentle', 150) > 0.65); assert.ok(share('hard', 'normal', 40) > 0.5);
});
for (const level of [6, 20]) test(`level ${level}: every creature and every type wins 40 to 60% of matches of three`, () => {
  const { creatures, types, turns } = fairness(content, level, 2500, dice(level + 1)); assert.equal(types.length, 6); assert.equal(creatures.length, 8); assert.ok(turns > 8 && turns < 20, `${turns} turns`);
  for (const c of [...creatures, ...types]) assert.ok(c.team > 0.4 && c.team < 0.6, `${c.id ?? c.type} ${c.team}`);
});
test('every match of the simulation ends', () => { const pick = dice(5); let s = match([one(['dew'], [{}])], [one(['hush'], [{ type: 'hush' }])]); while (!s.over) s = play(s, decide(s, 0, 'normal', pick), decide(s, 1, 'normal', pick)).state; assert.ok(s.turn < 30); });
