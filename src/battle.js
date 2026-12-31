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
  const state = {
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
  return changed(state, (now, out) => {
    for (const i of [0, 1]) react(now, i, 'enter', out);
  });
}

export const active = (state, side) => state.sides[side].team[state.sides[side].at];
export const awake = (state, side) => state.sides[side].team.filter(f => f.hp > 0).length;
export const costOf = (f, move) => move.breath + (f.status === 'muddled' ? 1 : 0);
export const pace = f => f.speed * (f.status === 'soaked' ? 0.5 : 1);

const canEnter = (state, side, to) => to !== state.sides[side].at && state.sides[side].team[to]?.hp > 0;
export function allowed(state, side, choice) {
  if (state.need.includes(true)) return state.need[side] ? choice?.do === 'switch' && canEnter(state, side, choice.to) : choice === null;
  const me = active(state, side);
  switch (choice?.do) {
    case 'move':
      return !!me.moves[choice.n] && costOf(me, me.moves[choice.n]) <= me.breath + OVERREACH;
    case 'switch':
      return me.status !== 'tangled' && canEnter(state, side, choice.to);
    case 'rest':
      return true;
    case 'gift':
    case 'leave':
      return side === 0 && !!state.wild;
    case 'invite':
      return side === 0 && state.wild?.trust >= 100;
    default:
      return false;
  }
}

// Everything a side may choose, without the things only a player meeting a creature can do.
export function choices(state, side) {
  if (state.need.includes(true) && !state.need[side]) return [null];
  const me = active(state, side);
  const all = [
    ...me.moves.map((_, n) => ({ do: 'move', n })),
    ...state.sides[side].team.map((_, to) => ({ do: 'switch', to })),
    { do: 'rest' },
  ];
  return all.filter(choice => allowed(state, side, choice));
}

const copied = state => ({
  ...state,
  need: [...state.need],
  sides: state.sides.map(({ at, team }) => ({ at, team: team.map(f => ({ ...f, shown: [...f.shown] })) })),
  wild: state.wild && { ...state.wild, counts: [...state.wild.counts] },
});

function changed(state, act) {
  const copy = copied(state);
  const events = [];
  act(copy, events);
  return { state: copy, events };
}

function luck(state) {
  // 0 up to 1
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), state.seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function play(state, a, b) {
  const picks = [a, b];
  if (state.over) throw Error('this match is over');
  for (const i of [0, 1]) if (!allowed(state, i, picks[i])) throw Error(`side ${i} can't choose ${JSON.stringify(picks[i])}`);
  return changed(state, (next, out) => {
    if (next.need.includes(true)) {
      for (const i of [0, 1]) if (next.need[i]) comeIn(next, i, picks[i].to, out);
      next.need = [false, false];
      return;
    }
    next.turn++;
    const order = inOrder(next, picks);
    for (const i of order) if (!next.over && active(next, i).hp > 0) act(next, i, picks[i], out);
    if (next.wild && !next.over) warm(next, picks[0], order[0] === 0, out);
    settle(next);
    if (!next.over) turnEnds(next, out);
    if (next.over) out.push({ type: 'over', ...next.over });
    else next.need = [0, 1].map(i => active(next, i).hp === 0);
  });
}

// Leaving and inviting come first, then switches, then quiet things, then moves by priority and speed.
const RANK = { leave: 9, invite: 9, switch: 8, gift: 7, rest: 7 };
function inOrder(state, picks) {
  const [one, two] = picks.map((choice, i) => [RANK[choice.do] ?? active(state, i).moves[choice.n].priority, pace(active(state, i))]);
  const ahead = one[0] - two[0] || one[1] - two[1] || luck(state) - 0.5;
  // Stryker disable EqualityOperator: luck is exactly a half once in four thousand million
  return ahead > 0 ? [0, 1] : [1, 0];
}

// Stryker restore EqualityOperator
function act(state, i, choice, out) {
  const me = active(state, i);
  if (choice.do === 'move') {
    useMove(state, i, choice.n, out);
    return;
  }
  me.last = null;
  if (choice.do === 'switch') {
    out.push({ type: 'leaves', side: i, creature: me.creature });
    react(state, i, 'leave', out);
    Object.assign(me, { status: null, turns: 0, shield: false, charged: false });
    breathe(me, 2);
    comeIn(state, i, choice.to, out);
  } else if (choice.do === 'rest') {
    breathe(me, 2);
    out.push({ type: 'rest', side: i });
  } else if (choice.do === 'gift') {
    const liked = choice.gift === state.wild.gift && !state.wild.gifted;
    out.push({ type: 'gift', gift: choice.gift, liked });
    if (liked) {
      state.wild.gifted = true;
      trusts(state, 30, 'gift', out);
    }
  } else if (choice.do === 'invite') state.over = { winner: 0, how: 'joined' };
  else state.over = { winner: null, how: 'left' };
}

const breathe = (f, n) => {
  f.breath = Math.min(BREATH, Math.max(0, f.breath + n));
};

function comeIn(state, i, to, out) {
  state.sides[i].at = to;
  out.push({ type: 'enters', side: i, creature: active(state, i).creature });
  react(state, i, 'enter', out);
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
function useMove(state, i, n, out) {
  const me = active(state, i);
  const foe = active(state, 1 - i);
  const move = me.moves[n];
  const short = Math.max(0, costOf(me, move) - me.breath);
  me.shown[n] = true;
  me.breath = Math.max(0, me.breath - costOf(me, move));
  out.push({ type: 'move', side: i, move: move.id, again: me.last === n });
  me.last = n;
  let dealt = 0;
  if (move.power && foe.hp > 0) {
    const how = strength(multiplier(move.type, foe.types));
    dealt = Math.min(foe.hp, Math.max(1, Math.round(blow(me, foe, move) * (0.95 + luck(state) * 0.1))));
    if (me.status === 'dazzled') clear(state, i, out);
    me.charged = foe.shield = false;
    hurt(state, 1 - i, dealt, { how: 'hit', strength: how, move: move.type }, out);
    if (how === 'strong') afflict(state, 1 - i, LEAVES[move.type], 2, out);
    if (foe.hp > 0) react(state, 1 - i, 'struck', out);
  }
  effects(state, i, move.effects, dealt, out);
  hurt(state, i, Math.round(me.max * 0.08 * short), { how: 'overreach' }, out);
}

function hurt(state, i, amount, why, out) {
  const fighter = active(state, i);
  const lost = Math.min(fighter.hp, amount);
  if (!lost) return;
  fighter.hp -= lost;
  out.push({ type: 'hurt', side: i, amount: lost, hp: fighter.hp, ...why });
  if (!fighter.hp) out.push({ type: 'dozes', side: i, creature: fighter.creature });
  else if (!fighter.wasLow && fighter.hp * 2 < fighter.max) {
    fighter.wasLow = true;
    react(state, i, 'low', out);
  }
}

function afflict(state, i, status, turns, out) {
  const fighter = active(state, i);
  if (!fighter.hp || fighter.status) return;
  if (fighter.trait?.immune?.includes(status)) {
    out.push({ type: 'immune', side: i, status });
    return;
  }
  fighter.status = status;
  fighter.turns = turns;
  out.push({ type: 'status', side: i, status });
}

function clear(state, i, out) {
  const fighter = active(state, i);
  out.push({ type: 'clear', side: i, status: fighter.status });
  fighter.status = null;
  fighter.turns = 0;
}

// A trait is a moment (enter, leave, turn, struck, low) and the effects that happen then.
function react(state, i, hook, out) {
  const { trait } = active(state, i);
  if (trait?.hook !== hook) return;
  out.push({ type: 'trait', side: i, trait: trait.id });
  effects(state, i, trait.effects, 0, out);
}

// The whole list of what moves and traits can do. Packs choose from it and give the numbers.
export const EFFECTS = ['status', 'heal', 'drain', 'breath', 'shield', 'charge', 'cleanse', 'tire'];
function effects(state, i, list, dealt, out) {
  for (const effect of list) {
    const to = effect.to === 'foe' ? 1 - i : i;
    const fighter = active(state, to);
    if (!fighter.hp) continue;
    if (effect.do === 'status') afflict(state, to, effect.status, effect.turns, out);
    else if (effect.do === 'heal') heal(fighter, to, (fighter.max * effect.amount) / 100, out);
    else if (effect.do === 'drain') heal(fighter, to, (dealt * effect.amount) / 100, out);
    else if (effect.do === 'breath') {
      breathe(fighter, effect.amount);
      out.push({ type: 'breath', side: to, amount: effect.amount });
    } else if (effect.do === 'shield') {
      fighter.shield = true;
      out.push({ type: 'shield', side: to });
    } else if (effect.do === 'charge') {
      fighter.charged = true;
      out.push({ type: 'charge', side: to });
    } else if (effect.do === 'cleanse') {
      if (fighter.status) clear(state, to, out);
    } else hurt(state, to, Math.round((fighter.max * effect.amount) / 100), { how: 'tire' }, out);
  }
}

function heal(fighter, side, amount, out) {
  const got = Math.min(fighter.max - fighter.hp, Math.round(amount));
  if (got) {
    fighter.hp += got;
    out.push({ type: 'heal', side, amount: got, hp: fighter.hp });
  }
}

function settle(state) {
  const down = [0, 1].map(i => !awake(state, i));
  if (down[0] || down[1]) state.over = { winner: down[0] && down[1] ? null : down[0] ? 1 : 0, how: 'dozed' };
}

function turnEnds(state, out) {
  for (const i of [0, 1]) {
    const fighter = active(state, i);
    if (fighter.hp && fighter.status === 'smoulder') hurt(state, i, Math.round(fighter.max * 0.06), { how: 'smoulder' }, out);
    if (fighter.hp) react(state, i, 'turn', out);
    for (const one of state.sides[i].team) breathe(one, one.status === 'drowsy' ? 1 : 3);
    if (fighter.hp && fighter.status && --fighter.turns === 0) clear(state, i, out);
  }
  settle(state);
  if (state.wild && state.turn >= WILD_TURNS) state.over ??= { winner: null, how: 'gone' };
}

// Trust, from what you do in front of a creature you met.
function trusts(state, amount, why, out) {
  const before = state.wild.trust;
  state.wild.trust = Math.min(100, Math.max(0, before + amount));
  out.push({ type: 'trust', amount: state.wild.trust - before, trust: state.wild.trust, why });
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

function warm(state, choice, first, out) {
  const me = active(state, 0);
  const it = active(state, 1);
  const wild = state.wild;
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
  if (!wild.half && it.hp * 2 < it.max) {
    wild.half = true;
    trusts(state, 25, 'half', out);
  }
  wild.likes.forEach((like, n) => {
    if (LIKES[like.when](turn, like)) wild.counts[n]++;
    if (!wild.liked && wild.counts[n] >= (like.times ?? 1)) {
      wild.liked = true;
      trusts(state, 35, 'like', out);
    }
  });
  if (!move?.power) trusts(state, 10, 'calm', out);
  if (turn.again) trusts(state, -10, 'again', out);
}
