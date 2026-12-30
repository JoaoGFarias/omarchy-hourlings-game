// How fair the creatures and types are: node scripts/balance.mjs [matches each] [pack.json]
// Teams of three, drawn at random, both played by the same opponent. Then each creature alone against each other.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beginMatch, play } from '../src/battle.js';
import { decide, view } from '../src/minds.js';
import { loadPacks } from '../src/packs.js';
import { fighterOf, grown, newOwned } from '../src/team.js';

const read = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8');
export function dice(seed) { return n => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); }; }
export function contest(content, ids, level, pick, minds = ['normal', 'normal']) {
  let s = beginMatch({ teams: ids.map(team => team.map(id => fighterOf(content, newOwned(content, 0, id, level)))), seed: pick(1e9) }).state;
  while (!s.over && s.turn < 200) s = play(s, decide(view(s, 0, pick), 0, minds[0], pick), decide(view(s, 1, pick), 1, minds[1], pick)).state;
  return { share: s.over?.winner === 0 ? 1 : s.over?.winner === 1 ? 0 : 0.5, turns: s.turn };
}
// The creatures as they are found at a level: first forms before they grow, grown ones after.
export const pool = (content, level) => [...content.creatures.values()].filter(c => grown(content, c.id, level) === c.id && ![...content.creatures.values()].some(young => young.grows?.to === c.id && young.grows.level > level)).map(c => c.id);
export function fairness(content, level, matches, pick) {
  const ids = pool(content, level), tally = new Map(ids.map(id => [id, { won: 0, played: 0 }])), alone = new Map(ids.map(id => [id, 0])), types = {};
  let turns = 0;
  const draw = () => { const left = [...ids], team = []; while (team.length < 3) team.push(...left.splice(pick(left.length), 1)); return team; };
  for (let i = 0; i < matches; i++) { const teams = [draw(), draw()], r = contest(content, teams, level, pick); turns += r.turns; teams.forEach((team, side) => { for (const id of team) { const t = tally.get(id); t.won += side ? 1 - r.share : r.share; t.played++; } }); }
  const rounds = Math.max(2, Math.round(matches / 100));
  for (const a of ids) for (const b of ids) if (a !== b) for (let i = 0; i < rounds; i++) alone.set(a, alone.get(a) + contest(content, [[a], [b]], level, pick).share / rounds / (ids.length - 1));
  for (const id of ids) for (const type of content.creatures.get(id).types) { const t = types[type] ??= { won: 0, played: 0 }, one = tally.get(id); t.won += one.won; t.played += one.played; }
  return { turns: turns / matches, creatures: ids.map(id => ({ id, team: tally.get(id).won / tally.get(id).played, alone: alone.get(id) })), types: Object.entries(types).map(([type, t]) => ({ type, team: t.won / t.played })) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const matches = Number(process.argv[2] ?? 2000), { content, packs } = loadPacks([read('../src/base-pack.json'), ...process.argv.slice(3).map(f => fs.readFileSync(f, 'utf8'))]), share = n => `${(n * 100).toFixed(1)}%`;
  for (const p of packs) if (p.errors.length) { console.error(p.id, p.errors); process.exit(1); }
  for (const level of [6, 20]) {
    const r = fairness(content, level, matches, dice(level)); console.log(`\nLevel ${level}, ${matches} matches of three, ${r.turns.toFixed(1)} turns each`);
    for (const c of r.creatures) console.log(`  ${c.id.padEnd(22)} in a team ${share(c.team).padStart(6)}   alone ${share(c.alone).padStart(6)}`);
    for (const t of r.types) console.log(`  ${t.type.padEnd(22)} in a team ${share(t.team).padStart(6)}`);
  }
  const pick = dice(7), ids = pool(content, 20), draw = () => { const left = [...ids]; return [0, 1, 2].map(() => left.splice(pick(left.length), 1)[0]); };
  for (const [a, b, n] of [['normal', 'gentle', 400], ['hard', 'normal', 60]]) { let won = 0; for (let i = 0; i < n; i++) { const teams = [draw(), draw()]; won += contest(content, teams, 20, pick, [a, b]).share + 1 - contest(content, teams, 20, pick, [b, a]).share; } console.log(`\n${a} against ${b}: ${share(won / n / 2)} of ${n * 2}`); }
}
