// How fair the creatures and types are: node scripts/balance.mjs [matches each] [pack.json]
// Teams of three, drawn at random, both played by the same opponent. Then each creature alone against each other.
import fs from 'node:fs';
import { loadPacks } from '../src/packs.js';
import { contest, dice, fairness, pool } from '../testlib/balance.js';

const read = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8');
const matches = Number(process.argv[2] ?? 2000);
const { content, packs } = loadPacks([read('../src/base-pack.json'), ...process.argv.slice(3).map(f => fs.readFileSync(f, 'utf8'))]);
const share = n => `${(n * 100).toFixed(1)}%`;
for (const p of packs)
  if (p.errors.length) {
    console.error(p.id, p.errors);
    process.exit(1);
  }
for (const level of [6, 20]) {
  const r = fairness(content, level, matches, dice(level));
  console.log(`\nLevel ${level}, ${matches} matches of three, ${r.turns.toFixed(1)} turns each`);
  for (const c of r.creatures)
    console.log(`  ${c.id.padEnd(22)} in a team ${share(c.team).padStart(6)}   alone ${share(c.alone).padStart(6)}`);
  for (const t of r.types) console.log(`  ${t.type.padEnd(22)} in a team ${share(t.team).padStart(6)}`);
}

const pick = dice(7);
const ids = pool(content, 20);
const draw = () => {
  const left = [...ids];
  return [0, 1, 2].map(() => left.splice(pick(left.length), 1)[0]);
};

for (const [a, b, n] of [
  ['normal', 'gentle', 400],
  ['hard', 'normal', 60],
]) {
  let won = 0;
  for (let i = 0; i < n; i++) {
    const teams = [draw(), draw()];
    won += contest(content, teams, 20, pick, [a, b]).share + 1 - contest(content, teams, 20, pick, [b, a]).share;
  }
  console.log(`\n${a} against ${b}: ${share(won / n / 2)} of ${n * 2}`);
}
