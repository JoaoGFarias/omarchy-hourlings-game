// A match between two teams, with no drawing and no page. play(state, a, b) takes what each side chose and gives
// back a new state and the events that led there; the state it was given is left as it was. All luck comes from
// state.seed, so the same choices always give the same match.
export const DIAL = ['dew', 'bloom', 'blaze', 'kiln', 'gloam', 'hush'];
export const LEVEL_CAP = 30;
export const BREATH = 10;
export const OVERREACH = 2;
export const WILD_TURNS = 10;
export const LEAVES = { dew: 'soaked', bloom: 'tangled', blaze: 'dazzled', kiln: 'smoulder', gloam: 'muddled', hush: 'drowsy' };
export const STATUSES = Object.values(LEAVES);

// Every hour beats the next two on the dial, and is weak against the two before it.
export const against = (attack, type) => [1, 1.4, 1.4, 1, 0.75, 0.75][(DIAL.indexOf(type) - DIAL.indexOf(attack) + 6) % 6];
export const multiplier = (attack, types) =>
  Math.min(
    2,
    Math.max(
      0.5,
      types.reduce((all, type) => all * against(attack, type), 1),
    ),
  );
export const strength = m => (m > 1.1 ? 'strong' : m < 0.9 ? 'weak' : 'even');
export const growth = level => 1 + 0.05 * (level - 1);

// spec: { creature, types, stats, level, moves, trait }. Only health and damage grow with the level.
export function makeFighter({ creature, types, stats, level, moves, trait = null }) {
  const max = Math.round(stats.hp * growth(level));
  return {
    creature,
    types,
    level,
    might: stats.might,
    guard: stats.guard,
    speed: stats.speed,
    max,
    hp: max,
    breath: BREATH,
    status: null,
    turns: 0,
    shield: false,
    charged: false,
    wasLow: false,
    last: null,
    moves,
    shown: moves.map(() => false),
    trait,
  };
}

// wild: { likes, gift, trust } when side 1 is a creature you met, and null when it is another person's team.
export function beginMatch({ teams, seed, wild = null }) {
  const s = {
    turn: 0,
    seed: seed >>> 0,
    sides: teams.map(team => ({ at: 0, team })),
    need: [false, false],
    over: null,
    wild: wild && {
      likes: wild.likes,
      gift: wild.gift,
      trust: wild.trust,
      liked: false,
      half: false,
      gifted: false,
      counts: wild.likes.map(() => 0),
    },
  };
  return changed(s, (now, out) => {
    for (const i of [0, 1]) react(now, i, 'enter', out);
  });
}

export const active = (s, side) => s.sides[side].team[s.sides[side].at];
export const awake = (s, side) => s.sides[side].team.filter(f => f.hp > 0).length;
export const costOf = (f, move) => move.breath + (f.status === 'muddled' ? 1 : 0);
export const pace = f => f.speed * (f.status === 'soaked' ? 0.5 : 1);

const canEnter = (s, side, to) => to !== s.sides[side].at && s.sides[side].team[to]?.hp > 0;
export function allowed(s, side, choice) {
  if (s.need.includes(true)) return s.need[side] ? choice?.do === 'switch' && canEnter(s, side, choice.to) : choice === null;
  const me = active(s, side);
  switch (choice?.do) {
    case 'move':
      return !!me.moves[choice.n] && costOf(me, me.moves[choice.n]) <= me.breath + OVERREACH;
    case 'switch':
      return me.status !== 'tangled' && canEnter(s, side, choice.to);
    case 'rest':
      return true;
    case 'gift':
    case 'leave':
      return side === 0 && !!s.wild;
    case 'invite':
      return side === 0 && s.wild?.trust >= 100;
    default:
      return false;
  }
}

// Everything a side may choose, without the things only a player meeting a creature can do.
export function choices(s, side) {
  if (s.need.includes(true) && !s.need[side]) return [null];
  const me = active(s, side);
  const all = [
    ...me.moves.map((_, n) => ({ do: 'move', n })),
    ...s.sides[side].team.map((_, to) => ({ do: 'switch', to })),
    { do: 'rest' },
  ];
  return all.filter(choice => allowed(s, side, choice));
}

const copied = s => ({
  ...s,
  need: [...s.need],
  sides: s.sides.map(({ at, team }) => ({ at, team: team.map(f => ({ ...f, shown: [...f.shown] })) })),
  wild: s.wild && { ...s.wild, counts: [...s.wild.counts] },
});

function changed(state, act) {
  const s = copied(state);
  const events = [];
  act(s, events);
  return { state: s, events };
}

function luck(s) {
  // 0 up to 1
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), s.seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function play(state, a, b) {
  const picks = [a, b];
  if (state.over) throw Error('this match is over');
  for (const i of [0, 1]) if (!allowed(state, i, picks[i])) throw Error(`side ${i} can't choose ${JSON.stringify(picks[i])}`);
  return changed(state, (s, out) => {
    if (s.need.includes(true)) {
      for (const i of [0, 1]) if (s.need[i]) comeIn(s, i, picks[i].to, out);
      s.need = [false, false];
      return;
    }
    s.turn++;
    const order = inOrder(s, picks);
    for (const i of order) if (!s.over && active(s, i).hp > 0) act(s, i, picks[i], out);
    if (s.wild && !s.over) warm(s, picks[0], order[0] === 0, out);
    settle(s);
    if (!s.over) turnEnds(s, out);
    if (s.over) out.push({ type: 'over', ...s.over });
    else s.need = [0, 1].map(i => active(s, i).hp === 0);
  });
}

// Leaving and inviting come first, then switches, then quiet things, then moves by priority and speed.
const RANK = { leave: 9, invite: 9, switch: 8, gift: 7, rest: 7 };
function inOrder(s, picks) {
  const [one, two] = picks.map((choice, i) => [RANK[choice.do] ?? active(s, i).moves[choice.n].priority, pace(active(s, i))]);
  const ahead = one[0] - two[0] || one[1] - two[1] || luck(s) - 0.5;
  // Stryker disable EqualityOperator: luck is exactly a half once in four thousand million
  return ahead > 0 ? [0, 1] : [1, 0];
}

// Stryker restore EqualityOperator
function act(s, i, choice, out) {
  const me = active(s, i);
  if (choice.do === 'move') {
    useMove(s, i, choice.n, out);
    return;
  }
  me.last = null;
  if (choice.do === 'switch') {
    out.push({ type: 'leaves', side: i, creature: me.creature });
    react(s, i, 'leave', out);
    Object.assign(me, { status: null, turns: 0, shield: false, charged: false });
    breathe(me, 2);
    comeIn(s, i, choice.to, out);
  } else if (choice.do === 'rest') {
    breathe(me, 2);
    out.push({ type: 'rest', side: i });
  } else if (choice.do === 'gift') {
    const liked = choice.gift === s.wild.gift && !s.wild.gifted;
    out.push({ type: 'gift', gift: choice.gift, liked });
    if (liked) {
      s.wild.gifted = true;
      trusts(s, 30, 'gift', out);
    }
  } else if (choice.do === 'invite') s.over = { winner: 0, how: 'joined' };
  else s.over = { winner: null, how: 'left' };
}

const breathe = (f, n) => {
  f.breath = Math.min(BREATH, Math.max(0, f.breath + n));
};

function comeIn(s, i, to, out) {
  s.sides[i].at = to;
  out.push({ type: 'enters', side: i, creature: active(s, i).creature });
  react(s, i, 'enter', out);
}

// What a hit takes, before luck.
export const blow = (me, foe, move) =>
  ((0.24 * move.power * me.might) / foe.guard) *
  growth(me.level) *
  multiplier(move.type, foe.types) *
  (me.types.includes(move.type) ? 1.1 : 1) *
  (me.status === 'dazzled' ? 0.7 : 1) *
  (me.charged ? 1.5 : 1) *
  (foe.shield ? 0.5 : 1);
function useMove(s, i, n, out) {
  const me = active(s, i);
  const foe = active(s, 1 - i);
  const move = me.moves[n];
  const short = Math.max(0, costOf(me, move) - me.breath);
  me.shown[n] = true;
  me.breath = Math.max(0, me.breath - costOf(me, move));
  out.push({ type: 'move', side: i, move: move.id, again: me.last === n });
  me.last = n;
  let dealt = 0;
  if (move.power && foe.hp > 0) {
    const how = strength(multiplier(move.type, foe.types));
    dealt = Math.min(foe.hp, Math.max(1, Math.round(blow(me, foe, move) * (0.95 + luck(s) * 0.1))));
    if (me.status === 'dazzled') clear(s, i, out);
    me.charged = foe.shield = false;
    hurt(s, 1 - i, dealt, { how: 'hit', strength: how, move: move.type }, out);
    if (how === 'strong') afflict(s, 1 - i, LEAVES[move.type], 2, out);
    if (foe.hp > 0) react(s, 1 - i, 'struck', out);
  }
  effects(s, i, move.effects, dealt, out);
  hurt(s, i, Math.round(me.max * 0.08 * short), { how: 'overreach' }, out);
}

function hurt(s, i, amount, why, out) {
  const f = active(s, i);
  const lost = Math.min(f.hp, amount);
  if (!lost) return;
  f.hp -= lost;
  out.push({ type: 'hurt', side: i, amount: lost, hp: f.hp, ...why });
  if (!f.hp) out.push({ type: 'dozes', side: i, creature: f.creature });
  else if (!f.wasLow && f.hp * 2 < f.max) {
    f.wasLow = true;
    react(s, i, 'low', out);
  }
}

function afflict(s, i, status, turns, out) {
  const f = active(s, i);
  if (!f.hp || f.status) return;
  if (f.trait?.immune?.includes(status)) {
    out.push({ type: 'immune', side: i, status });
    return;
  }
  f.status = status;
  f.turns = turns;
  out.push({ type: 'status', side: i, status });
}

function clear(s, i, out) {
  const f = active(s, i);
  out.push({ type: 'clear', side: i, status: f.status });
  f.status = null;
  f.turns = 0;
}

// A trait is a moment (enter, leave, turn, struck, low) and the effects that happen then.
function react(s, i, hook, out) {
  const { trait } = active(s, i);
  if (trait?.hook !== hook) return;
  out.push({ type: 'trait', side: i, trait: trait.id });
  effects(s, i, trait.effects, 0, out);
}

// The whole list of what moves and traits can do. Packs choose from it and give the numbers.
export const EFFECTS = ['status', 'heal', 'drain', 'breath', 'shield', 'charge', 'cleanse', 'tire'];
function effects(s, i, list, dealt, out) {
  for (const e of list) {
    const to = e.to === 'foe' ? 1 - i : i;
    const f = active(s, to);
    if (!f.hp) continue;
    if (e.do === 'status') afflict(s, to, e.status, e.turns, out);
    else if (e.do === 'heal') heal(f, to, (f.max * e.amount) / 100, out);
    else if (e.do === 'drain') heal(f, to, (dealt * e.amount) / 100, out);
    else if (e.do === 'breath') {
      breathe(f, e.amount);
      out.push({ type: 'breath', side: to, amount: e.amount });
    } else if (e.do === 'shield') {
      f.shield = true;
      out.push({ type: 'shield', side: to });
    } else if (e.do === 'charge') {
      f.charged = true;
      out.push({ type: 'charge', side: to });
    } else if (e.do === 'cleanse') {
      if (f.status) clear(s, to, out);
    } else hurt(s, to, Math.round((f.max * e.amount) / 100), { how: 'tire' }, out);
  }
}

function heal(f, side, amount, out) {
  const got = Math.min(f.max - f.hp, Math.round(amount));
  if (got) {
    f.hp += got;
    out.push({ type: 'heal', side, amount: got, hp: f.hp });
  }
}

function settle(s) {
  const down = [0, 1].map(i => !awake(s, i));
  if (down[0] || down[1]) s.over = { winner: down[0] && down[1] ? null : down[0] ? 1 : 0, how: 'dozed' };
}

function turnEnds(s, out) {
  for (const i of [0, 1]) {
    const f = active(s, i);
    if (f.hp && f.status === 'smoulder') hurt(s, i, Math.round(f.max * 0.06), { how: 'smoulder' }, out);
    if (f.hp) react(s, i, 'turn', out);
    for (const one of s.sides[i].team) breathe(one, one.status === 'drowsy' ? 1 : 3);
    if (f.hp && f.status && --f.turns === 0) clear(s, i, out);
  }
  settle(s);
  if (s.wild && s.turn >= WILD_TURNS) s.over ??= { winner: null, how: 'gone' };
}

// Trust, from what you do in front of a creature you met.
function trusts(s, amount, why, out) {
  const before = s.wild.trust;
  s.wild.trust = Math.min(100, Math.max(0, before + amount));
  out.push({ type: 'trust', amount: s.wild.trust - before, trust: s.wild.trust, why });
}

export const LIKES = {
  healed: t => t.move?.effects.some(e => e.do === 'heal'),
  acted_first: t => t.first && !!t.move,
  no_attack: t => !t.move?.power,
  light_move: t => t.move?.breath <= 2,
  no_heavy: t => !(t.move?.breath >= 6),
  took_hit: t => t.hit && t.choice.do !== 'switch' && t.up,
  switched: t => t.choice.do === 'switch',
  waited: t => t.choice.do === 'rest',
  move_type: (t, like) => t.move?.type === like.type,
  shielded: t => t.move?.effects.some(e => e.do === 'shield'),
  status_move: t => t.move?.effects.some(e => e.do === 'status'),
  any_gift: t => t.choice.do === 'gift',
  stayed: t => t.choice.do !== 'switch' && t.up,
  new_move: t => !!t.move && !t.again,
};

function warm(s, choice, first, out) {
  const me = active(s, 0);
  const it = active(s, 1);
  const w = s.wild;
  const move = me.moves[choice.n];
  const turn = {
    choice,
    move,
    first,
    hit: out.some(e => e.how === 'hit' && e.side === 0),
    up: me.hp > 0,
    again: out.find(e => e.type === 'move' && e.side === 0)?.again,
  };
  if (!it.hp) return;
  if (!w.half && it.hp * 2 < it.max) {
    w.half = true;
    trusts(s, 25, 'half', out);
  }
  w.likes.forEach((like, n) => {
    if (LIKES[like.when](turn, like)) w.counts[n]++;
    if (!w.liked && w.counts[n] >= (like.times ?? 1)) {
      w.liked = true;
      trusts(s, 35, 'like', out);
    }
  });
  if (!move?.power) trusts(s, 10, 'calm', out);
  if (turn.again) trusts(s, -10, 'again', out);
}
