import { test } from 'node:test';
import assert from 'node:assert/strict';
import { base } from '../testlib/base.js';
import { contest, dice, fairness, pool } from '../testlib/balance.js';

const { content } = base();
test('better minds win more', () => {
  const pick = dice(11);
  const ids = pool(content, 20);
  const draw = () => {
    const left = [...ids];
    return [0, 1, 2].map(() => left.splice(pick(left.length), 1)[0]);
  };
  const share = (a, b, n) => {
    let won = 0;
    for (let i = 0; i < n; i++) {
      const teams = [draw(), draw()];
      won += contest(content, teams, 20, pick, [a, b]).share + 1 - contest(content, teams, 20, pick, [b, a]).share;
    }
    return won / n / 2;
  };
  assert.ok(share('normal', 'gentle', 150) > 0.65);
  assert.ok(share('hard', 'normal', 40) > 0.5);
});

for (const level of [6, 20])
  test(`level ${level}: every creature and every type wins 42 to 58% of matches of three, and every creature 42 to 58% of its duels`, () => {
    const { creatures, types, turns } = fairness(content, level, 6000, dice(level + 1));
    assert.equal(types.length, 6);
    assert.equal(creatures.length, content.creatures.size - 8, 'one of each line');
    assert.ok(turns > 8 && turns < 20, `${turns} turns`);
    for (const c of [...creatures, ...types]) assert.ok(c.team > 0.42 && c.team < 0.58, `${c.id ?? c.type} ${c.team}`);
    for (const c of creatures) assert.ok(c.alone > 0.42 && c.alone < 0.58, `${c.id} alone ${c.alone}`);
  });
