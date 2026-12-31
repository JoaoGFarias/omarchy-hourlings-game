// Matches between computer players, to see how fair the creatures and types are: for the tests and scripts/balance.mjs.
import { beginMatch, play } from '../src/battle.js';
import { decide, view } from '../src/minds.js';
import { fighterOf, grown, newOwned } from '../src/team.js';

export function dice(seed) {
  return n => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

export function contest(content, ids, level, pick, minds = ['normal', 'normal']) {
  let s = beginMatch({
    teams: ids.map(team => team.map(id => fighterOf(content, newOwned(content, 0, id, level)))),
    seed: pick(1e9),
  }).state;
  while (!s.over && s.turn < 200)
    s = play(s, decide(view(s, 0, pick), 0, minds[0], pick), decide(view(s, 1, pick), 1, minds[1], pick)).state;
  return { share: s.over?.winner === 0 ? 1 : s.over?.winner === 1 ? 0 : 0.5, turns: s.turn };
}

// The creatures as they are found at a level: first forms before they grow, grown ones after.
export const pool = (content, level) =>
  [...content.creatures.values()]
    .filter(
      c =>
        grown(content, c.id, level) === c.id &&
        ![...content.creatures.values()].some(young => young.grows?.to === c.id && young.grows.level > level),
    )
    .map(c => c.id);
export function fairness(content, level, matches, pick) {
  const ids = pool(content, level);
  const tally = new Map(ids.map(id => [id, { won: 0, played: 0 }]));
  const alone = new Map(ids.map(id => [id, 0]));
  const types = {};
  let turns = 0;
  const draw = () => {
    const left = [...ids];
    const team = [];
    while (team.length < 3) team.push(...left.splice(pick(left.length), 1));
    return team;
  };
  for (let i = 0; i < matches; i++) {
    const teams = [draw(), draw()];
    const r = contest(content, teams, level, pick);
    turns += r.turns;
    teams.forEach((team, side) => {
      for (const id of team) {
        const t = tally.get(id);
        t.won += side ? 1 - r.share : r.share;
        t.played++;
      }
    });
  }
  const rounds = Math.max(2, Math.round(matches / 100));
  for (const a of ids)
    for (const b of ids)
      if (a !== b)
        for (let i = 0; i < rounds; i++)
          alone.set(a, alone.get(a) + contest(content, [[a], [b]], level, pick).share / rounds / (ids.length - 1));
  for (const id of ids)
    for (const type of content.creatures.get(id).types) {
      const t = (types[type] ??= { won: 0, played: 0 });
      const one = tally.get(id);
      t.won += one.won;
      t.played += one.played;
    }
  return {
    turns: turns / matches,
    creatures: ids.map(id => ({ id, team: tally.get(id).won / tally.get(id).played, alone: alone.get(id) })),
    types: Object.entries(types).map(([type, t]) => ({ type, team: t.won / t.played })),
  };
}
