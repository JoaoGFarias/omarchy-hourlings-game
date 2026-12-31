import { STATUSES, active, against, awake, blow, choices, costOf, multiplier, play } from './battle.js';
// Computer opponents. They choose from view(): the match as that side sees it. It leaves out the moves the other
// side has not shown yet, puts a plain guess in their place, and says nothing about the choice being made now.
export const MINDS = ['gentle', 'normal', 'hard'];
export function view(s, side, pick) {
  const other = s.sides[1 - side];
  const unknown = f => f.types.map(type => ({ id: null, type, power: 50, breath: 3, priority: 0, effects: [] }));
  const team = other.team.map(f => {
    const moves = [...f.moves.filter((_, n) => f.shown[n]), ...(f.shown.includes(false) ? unknown(f) : [])];
    return { ...f, moves, shown: moves.map(() => true), last: null };
  });
  const sides = [...s.sides];
  sides[1 - side] = { ...other, team };
  return { ...s, sides, seed: pick(1e9) };
}

const most = (list, value) => list.reduce((best, one) => (value(one) > value(best) ? one : best));
// How well one creature stands against another: its best hour against theirs, less theirs against it.
const suits = (f, foe) =>
  Math.max(...f.moves.map(m => (m.power ? multiplier(m.type, foe.types) : 0))) -
  Math.max(...foe.types.map(type => multiplier(type, f.types))) +
  (f.hp / f.max) * 0.5;

// Stryker disable ArrayDeclaration: a habit nobody has heard of changes nothing
export function decide(s, side, mind, pick, habits = []) {
  // Stryker restore ArrayDeclaration
  const all = choices(s, side);
  const me = active(s, side);
  const foe = active(s, 1 - side);
  if (all.length === 1) return all[0];
  if (mind === 'gentle') {
    const fine = all.filter(
      c =>
        c.do === 'move' &&
        costOf(me, me.moves[c.n]) <= me.breath &&
        !(me.moves[c.n].power && multiplier(me.moves[c.n].type, foe.types) < 1),
    );
    return fine.length ? fine[pick(fine.length)] : (all.find(c => c.do === 'rest') ?? all[0]);
  }
  if (!all.some(c => c.do === 'rest')) return most(all, c => suits(s.sides[side].team[c.to], foe)); // someone has to come in
  if (mind === 'hard') {
    const { mix } = ahead(s, side, 2, 400);
    let at = pick(1000) / 1000;
    return all.at(mix.findIndex(share => (at -= share) < 0)); // rounding may leave none, and at(-1) is the last
  }
  const ranked = all.map(c => [worth(s, side, c, habits), c]).sort((a, b) => b[0] - a[0]);
  const near = ranked.filter(([w], i) => i < 2 && w > ranked[0][0] - 15);
  return near[pick(near.length)][1];
}

// What a choice is worth to the normal opponent, in hundredths of the foe's health.
export function worth(s, side, c, habits) {
  const me = active(s, side);
  const foe = active(s, 1 - side);
  if (c.do === 'rest') return me.breath < 3 ? 25 : 0;
  if (c.do === 'switch') return (suits(s.sides[side].team[c.to], foe) - suits(me, foe)) * 30 - 10 + (habits.includes('restless') ? 15 : 0);
  const move = me.moves[c.n];
  const share = blow(me, foe, move) / foe.max;
  const short = Math.max(0, costOf(me, move) - me.breath);
  return (
    Math.min(foe.hp / foe.max, share) * 100 +
    (share >= foe.hp / foe.max ? 50 : 0) -
    move.breath -
    (move.power && multiplier(move.type, foe.types) < 1 ? 30 : 0) -
    short * (habits.includes('careful') ? 25 : 12) +
    move.effects.reduce((sum, e) => sum + helps(e, me, foe, habits), 0)
  );
}

function helps(e, me, foe, habits) {
  if (e.do === 'status') return e.to === 'foe' && !foe.status ? 20 + (habits.includes('trickster') ? 15 : 0) : 0;
  if (e.do === 'heal') return Math.min(e.amount, (1 - me.hp / me.max) * 100);
  if (e.do === 'shield') return me.shield ? 0 : 15;
  return e.do === 'charge' && !me.charged ? 15 : 0;
}

// Looks two turns on, over both sides' choices at once. As neither side sees the other's, the answer is a mix of
// choices rather than one.
const ILL = new Set(STATUSES);
export function standing_(s, side) {
  const team = i =>
    s.sides[i].team.reduce(
      (sum, f) =>
        sum + (f.hp ? 0.4 + f.hp / f.max + f.breath * 0.012 - (ILL.has(f.status) ? 0.07 : 0) + (f.shield || f.charged ? 0.08 : 0) : 0),
      0,
    );
  const met = (i, f = active(s, i), foe = active(s, 1 - i)) =>
    f.hp && foe.hp ? Math.max(...f.types.map(type => against(type, foe.types[0]))) * 0.12 : 0;
  return team(side) - team(1 - side) + met(side) - met(1 - side) + (awake(s, 1 - side) ? 0 : 2) - (awake(s, side) ? 0 : 2);
}

export function ahead(s, side, depth, rounds) {
  const mine = choices(s, side);
  const theirs = choices(s, 1 - side);
  const table = mine.map(a =>
    theirs.map(b => {
      const { state } = side ? play(s, b, a) : play(s, a, b);
      return depth === 1 || state.over ? standing_(state, side) : ahead(state, side, depth - 1, 40).value;
    }),
  );
  return settleOn(table, rounds);
}

// Both sides answer what the other has done so far, over and over; their habits come close to the best mix.
export function settleOn(table, rounds) {
  const mine = table.map(() => 0);
  const sumMine = table.map(() => 0);
  const sumTheirs = table[0].map(() => 0);
  let a = 0;
  for (let n = 0; n < rounds; n++) {
    mine[a]++;
    table[a].forEach((v, j) => {
      sumTheirs[j] += v;
    });
    const b = sumTheirs.indexOf(Math.min(...sumTheirs));
    table.forEach((row, i) => {
      sumMine[i] += row[b];
    });
    a = sumMine.indexOf(Math.max(...sumMine));
  }
  return { mix: mine.map(n => n / rounds), value: (Math.max(...sumMine) + Math.min(...sumTheirs)) / 2 / rounds };
}
