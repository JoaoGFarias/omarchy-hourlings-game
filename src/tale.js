import { beginMatch } from './battle.js';
import { find, isOpen } from './packs.js';
import { cleanNick, fighterOf, gain, latest, learnable, newOwned, wildXp } from './team.js';
// The story and the walking, with no page: where you are, who is near, what a quest does next, who joins, what is
// saved. game is the whole saved game and is plain data. Whatever has to be shown comes back as a list.
export const TEAM = 4;
export const IN_MATCH = 3;
export const REACH = 1.5;
export const REST_TIME = 45;
export const HOME = 'base:dawn_valley';
export const FIRST = 'base:kilnip';

const spots = (area, thing) => area.map.flatMap((row, y) => [...row].flatMap((char, x) => (area.legend[char] === thing ? [{ x, y }] : [])));
export const campOf = area => spots(area, 'camp')[0];
export function newGame(content) {
  const game = {
    v: 1,
    area: HOME,
    x: 0,
    y: 0,
    team: [newOwned(content, 1, FIRST, 5)],
    store: [],
    asleep: [],
    gifts: {},
    journal: { [FIRST]: { met: 2, trust: 0, joined: 0 } },
    flags: [],
    quests: {},
    taken: [],
    resting: {},
    won: [],
    uid: 1,
    time: 0,
  };
  Object.assign(game, campOf(content.areas.get(HOME)));
  game.y++;
  return game;
}

// ---- Walking
export const tile = (area, x, y) => area.legend[area.map[Math.round(y)]?.[Math.round(x)]] ?? null;
const free = (area, x, y) => {
  const thing = tile(area, x, y);
  return thing !== null && isOpen(thing);
};

const edges = (area, { x, y }) => ({ north: y === 0, south: y === area.map.length - 1, west: x === 0, east: x === area.map[0].length - 1 });
// Moves by a small step, sliding along what is in the way. Says which side you walked out of, if any.
const HALF = 0.28; // of how wide you are
export function walk(content, game, dx, dy) {
  const area = content.areas.get(game.area);
  const clear = (x, y) => [x - HALF, x + HALF].every(one => free(area, one, y)) && [y - HALF, y + HALF].every(one => free(area, x, one));
  const inside = (v, most) => Math.min(most, Math.max(0, v));
  const x = inside(game.x + dx, area.map[0].length - 1);
  const y = inside(game.y + dy, area.map.length - 1);
  if (clear(x, game.y)) game.x = x;
  if (clear(game.x, y)) game.y = y;
  const edge = edges(area, game);
  const toward = { north: dy < 0, south: dy > 0, west: dx < 0, east: dx > 0 };
  return Object.keys(toward).find(side => toward[side] && edge[side]) ?? null;
}

// The way from here to a spot, tile by tile; to beside it, if the spot itself can't be stood on. null: no way.
export function route(area, from, to) {
  const start = { x: Math.round(from.x), y: Math.round(from.y), back: null };
  const seen = new Set();
  const line = [start];
  const stand = free(area, to.x, to.y);
  for (const at of line) {
    if (stand ? at.x === to.x && at.y === to.y : Math.abs(at.x - to.x) + Math.abs(at.y - to.y) === 1) {
      const way = [];
      for (let step = at; step.back; step = step.back) way.unshift({ x: step.x, y: step.y });
      return way;
    }
    for (const [x, y] of [
      [at.x, at.y - 1],
      [at.x, at.y + 1],
      [at.x - 1, at.y],
      [at.x + 1, at.y],
    ]) {
      const mark = `${x},${y}`;
      if (!seen.has(mark) && free(area, x, y)) {
        seen.add(mark);
        line.push({ x, y, back: at });
      }
    }
  }
  return null;
}

// Where you stand to talk with somebody: beside them, so that neither hides the other. It is the nearest open spot a few
// steps away where none of the others stands, or where you are, when that is beside them already or there is no such spot.
export function beside(area, from, at, others = []) {
  if (Math.abs(from.x - at.x) >= 0.9) return { x: from.x, y: from.y };
  const spots = [-1, 1].flatMap(side => [0, 1, -1].map(y => ({ x: at.x + side, y: at.y + y })));
  const near = spots
    .filter(({ x, y }) => free(area, x, y) && !others.some(one => one.x === x && one.y === y) && route(area, from, { x, y })?.length <= 4)
    .map(spot => ({ ...spot, far: Math.hypot(spot.x - from.x, spot.y - from.y) + Math.abs(spot.y - at.y) }))
    .sort((a, b) => a.far - b.far)[0];
  return near ? { x: near.x, y: near.y } : { x: from.x, y: from.y };
}

// What is in an area now: people, creatures that are up, gifts not yet taken, signs and camps.
export function things(content, game) {
  const area = content.areas.get(game.area);
  const all = [];
  area.map.forEach((row, y) =>
    [...row].forEach((char, x) => {
      const what = area.legend[char];
      const key = `${game.area} ${x},${y}`;
      const only = area.only?.[char];
      const kind =
        what === 'camp' || what === 'sign' || what === 'clock'
          ? what
          : ['creatures', 'people', 'gifts'].find(name => find(content, name, what));
      if (!kind || (only && !holds(game, only)) || game.taken.includes(key) || game.resting[key] > game.time) return;
      all.push({ kind, id: what, x, y, key });
    }),
  );
  return all;
}

export const nearby = (content, game) =>
  things(content, game)
    .map(one => ({ ...one, far: Math.hypot(one.x - game.x, one.y - game.y) }))
    .sort((a, b) => a.far - b.far);
export const inReach = (content, game) => nearby(content, game).find(one => one.far <= REACH) ?? null;
export function heading(dx, dy) {
  const names = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
  return names[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}

// Where a side leads: to areas that hang on this one, or back to the one this hangs on. Some roads open after a quest.
const FACING = { north: 'south', south: 'north', east: 'west', west: 'east' };
export function ways(content, id, side, game) {
  const { link } = content.areas.get(id);
  const on = [...content.areas.values()]
    .filter(a => a.link?.from === id && a.link.side === side && (!a.link.after || isDone(content, game, a.link.after)))
    .map(a => a.id);
  return link && FACING[link.side] === side ? [link.from, ...on] : on;
}

export function arrive(content, game, id, side = null) {
  const area = content.areas.get(id);
  const doors = side
    ? area.map.flatMap((row, y) => [...row].map((_, x) => ({ x, y }))).filter(at => edges(area, at)[FACING[side]] && free(area, at.x, at.y))
    : [];
  game.area = id;
  Object.assign(game, doors[Math.floor(doors.length / 2)] ?? campOf(area));
}

// The look of an area now, with the changes your choices made.
export function mood(content, game) {
  const area = content.areas.get(game.area);
  const now = {
    sky: area.sky,
    mist: area.mist ?? 0,
    light: area.light ?? {},
    clock: area.clock ?? null,
    going: false,
    ground: { ...area.ground },
  };
  for (const { if: flag, ground, ...rest } of area.changes ?? [])
    if (holds(game, flag)) {
      Object.assign(now, rest);
      Object.assign(now.ground, ground);
    }
  return now;
}

// ---- Quests
const holds = (game, flags) =>
  [flags].flat().every(flag => (flag[0] === '!' ? !game.flags.includes(flag.slice(1)) : game.flags.includes(flag)));
const joined = game => Object.values(game.journal).reduce((sum, one) => sum + one.joined, 0);
export const isDone = (content, game, id) => (game.quests[id]?.at ?? 0) >= content.quests.get(id).steps.length;
function met(content, game, cond, event) {
  switch (cond.when) {
    case 'enter_area':
      return game.area === cond.area;
    case 'talked':
      return event.talked === cond.person;
    case 'recruited':
      return (game.journal[cond.creature]?.joined ?? 0) > 0;
    case 'recruited_any':
      return joined(game) >= cond.count;
    case 'won':
      return game.won.includes(cond.rival);
    case 'flag':
      return holds(game, cond.flag);
    case 'level':
      return game.team.some(one => one.level >= cond.level);
    default:
      return isDone(content, game, cond.quest);
  }
}

// Moves every quest on as far as it goes, and gives back what to show: say, ask, give, fight, or done.
export function advance(content, game, event = {}) {
  const show = [];
  for (const quest of content.quests.values()) {
    if (!game.quests[quest.id]) {
      if (!met(content, game, quest.start, event)) continue;
      game.quests[quest.id] = { at: 0, goal: null, seen: null };
      show.push({ do: 'quest', quest: quest.id });
    }
    const progress = game.quests[quest.id];
    const from = progress.at;
    const once = again => {
      const show = again || progress.seen !== progress.at;
      progress.seen = progress.at;
      return show;
    }; // a question or a match is put to you once, and again when you come back for it
    for (; progress.at < quest.steps.length; progress.at++) {
      const step = quest.steps[progress.at];
      if (step.if && !holds(game, step.if)) continue;
      if (step.say) show.push({ do: 'say', by: step.by ?? null, text: step.say });
      else if (step.goal) progress.goal = progress.at;
      else if (step.set) flag_(game, step.set);
      else if (step.give) {
        gift(game, step.give.gift, step.give.count);
        show.push({ do: 'give', gift: step.give.gift, count: step.give.count });
      } else if (step.rest) Object.assign(game, campOf(content.areas.get(game.area)));
      else if (step.until) {
        if (!met(content, game, step.until, event)) break;
        event = {};
      } else if (step.ask) {
        if (once(event.asked || (event.talked && (!step.by || event.talked === step.by))))
          show.push({ do: 'ask', quest: quest.id, by: step.by ?? null, text: step.ask.text, options: step.ask.options.map(o => o.text) });
        break;
      } else {
        const rival = content.rivals.get(step.fight);
        if (game.won.includes(rival.id)) continue;
        if (once(event.talked === rival.person)) show.push({ do: 'fight', rival: rival.id });
        break;
      }
    }
    if (progress.at > from && progress.at >= quest.steps.length) show.push({ do: 'done', quest: quest.id });
  }
  return show;
}

const flag_ = (game, name) => {
  if (!game.flags.includes(name)) game.flags.push(name);
};

export const gift = (game, id, count = 1) => {
  game.gifts[id] = (game.gifts[id] ?? 0) + count;
};

export function answer(content, game, quest, n) {
  const q = game.quests[quest];
  flag_(game, content.quests.get(quest).steps[q.at].ask.options[n].set);
  q.at++;
  return [...advance(content, game), ...(q.at === content.quests.get(quest).steps.length ? [{ do: 'done', quest }] : [])];
}

export function talk(content, game, id) {
  const show = advance(content, game, { talked: id });
  const { lines } = content.people.get(id);
  return show.length ? show : [{ do: 'say', by: id, text: (lines.find(line => !line.if || holds(game, line.if)) ?? lines.at(-1)).say }];
}

// The chapter a quest ends, if it ends one: which one it is, counted from 1, and whether its pack tells no further.
export function chapterOf(content, quest) {
  const all = [...content.phases.values()];
  const phase = all.find(one => one.quests.includes(quest));
  if (!phase) return null;
  const own = all.filter(one => one.id.split(':')[0] === phase.id.split(':')[0]);
  const n = own.indexOf(phase) + 1;
  return { n, last: n === own.length };
}

// What became of the six hours, once the last pin is in: each one moves, stays, or is shared between those who asked.
const FATES = [
  ['dawn_valley', 'dawn_shared', 'dawn_wound'],
  ['terraces', 'terrace_shared', 'terrace_wound'],
  ['noon_town', 'noon_shared', 'noon_dusk'],
  ['kiln_quarter', 'kiln_shared', 'kiln_wound'],
  ['dusk_city', 'dusk_shared', 'dusk_wound'],
  ['night_market', 'market_shared', 'market_wound'],
];
export const fates = game =>
  FATES.map(([area, shared, moves]) => ({
    area: `base:${area}`,
    fate: holds(game, `base:${shared}`) ? 'shared' : holds(game, `base:${moves}`) ? 'moves' : 'stays',
  }));

// What to do now, from the newest quest that isn't done.
export function goals(content, game) {
  return [...content.quests.values()]
    .filter(({ id }) => game.quests[id]?.goal != null)
    .map(({ id, name, steps }) => ({ quest: id, name, text: steps[game.quests[id].goal].goal, done: isDone(content, game, id) }));
}

export function take(game, thing) {
  game.taken.push(thing.key);
  gift(game, thing.id);
}

// ---- Matches
const ready = game => game.team.slice(0, IN_MATCH);
const note = (game, id) => (game.journal[id] ??= { met: 0, trust: 0, joined: 0 });
export function meet(content, game, thing, pick) {
  const [low, high] = content.areas.get(game.area).level;
  const it = { id: thing.id, level: low + pick(high - low + 1), training: [] };
  const seen = note(game, thing.id);
  const { likes, gift: liked = null } = find(content, 'creatures', thing.id);
  it.moves = latest(content, it.id, it.level);
  seen.met++;
  return {
    foes: [it],
    ...beginMatch({
      teams: [ready(game).map(one => fighterOf(content, one)), [fighterOf(content, it)]],
      seed: pick(2 ** 32),
      wild: { likes: likes.map(like => (like.type ? { ...like, type: like.type.split(':')[1] } : like)), gift: liked, trust: seen.trust },
    }),
  };
}

export function challenge(content, game, id, pick) {
  const foes = content.rivals
    .get(id)
    .team.map(({ creature, level }) => ({ id: creature, level, training: [], moves: latest(content, creature, level) }));
  for (const foe of foes) note(game, foe.id);
  return {
    foes,
    ...beginMatch({
      teams: [ready(game).map(one => fighterOf(content, one)), foes.map(foe => fighterOf(content, foe))],
      seed: pick(2 ** 32),
    }),
  };
}

// What a match leaves behind. Everyone rests afterwards, so only experience, trust and new friends count.
// Answers { won, joined, news: [{ uid, id, levels, learned, grew }], show }.
export function settleMatch(content, game, state, foes, { thing = null, rival = null } = {}) {
  const { winner, how } = state.over;
  const won = winner === 0;
  const out = { won, joined: null, news: [] };
  if (won)
    for (const [owned, part] of [...game.team.map(one => [one, 1]), ...game.store.map(one => [one, 0.75])]) {
      const xp = foes.reduce((sum, foe) => sum + wildXp(foe.level, owned.level) * (rival ? 2.5 : 1), 0);
      const news = gain(content, owned, Math.round(xp * part));
      if (news.levels) out.news.push({ uid: owned.uid, id: owned.id, level: owned.level, ...news });
    }
  if (thing) {
    const seen = note(game, thing.id);
    seen.trust = how === 'joined' ? 0 : Math.min(50, state.wild.trust);
    game.resting[thing.key] = game.time + REST_TIME;
    if (how === 'joined') {
      const friend = newOwned(content, ++game.uid, thing.id, foes[0].level);
      (game.team.length < TEAM ? game.team : game.store).push(friend);
      seen.joined++;
      seen.met = Math.max(2, seen.met);
      out.joined = friend;
    }
  }
  if (rival && won) game.won.push(rival);
  if (winner === 1) Object.assign(game, campOf(content.areas.get(game.area)));
  out.show = advance(content, game);
  return out;
}

// ---- The team
export function place(game, uid, to) {
  // to: a place in the team, or null for the store
  const all = [game.team, game.store];
  const from = all.find(list => list.some(one => one.uid === uid));
  const at = from.findIndex(one => one.uid === uid);
  if (to === null) {
    if (from === game.store || game.team.length === 1) return false;
    game.store.push(...game.team.splice(at, 1));
    return true;
  }
  if (from === game.team) {
    if (!game.team[to]) return false;
    [game.team[at], game.team[to]] = [game.team[to], game.team[at]];
    return true;
  }
  const [one] = game.store.splice(at, 1);
  if (game.team[to]) {
    game.store.push(game.team[to]);
    game.team[to] = one;
  } else game.team.push(one);
  return true;
}

// Takes a move up or puts it down: four at most, one at least.
export function toggleMove(content, owned, move, list = owned.moves, level = owned.level, id = owned.id) {
  const at = list.indexOf(move);
  if (at >= 0) {
    if (list.length === 1) return false;
    list.splice(at, 1);
    return true;
  }
  if (list.length >= 4 || !learnable(content, id, level).includes(move)) return false;
  list.push(move);
  return true;
}

// ---- Saving. What is read back is checked field by field, as it may be old, damaged, or from other packs.
// Creatures whose pack is gone sleep on a shelf with everything they know, and wake when it returns.
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const names = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length < 80) : []);
const table = v => Object.entries(Array.isArray(v) ? {} : (v ?? {}));
export function mend(content, was) {
  if (was?.v !== 1) return null;
  const game = newGame(content);
  const used = new Set();
  const all = [];
  for (const [first, list] of [
    [true, was.team],
    [false, was.store],
    [false, was.asleep],
  ])
    if (Array.isArray(list))
      for (const one of list) {
        if (typeof one?.id !== 'string' || !whole(one.uid, 1, 1e9) || !whole(one.level, 1, 30) || used.has(one.uid)) continue;
        used.add(one.uid);
        all.push([
          first,
          {
            uid: one.uid,
            id: one.id,
            level: one.level,
            xp: whole(one.xp, 0, 40 * one.level) ? one.xp : 0,
            moves: names(one.moves).slice(0, 4),
            match: Array.isArray(one.match) ? names(one.match).slice(0, 4) : null,
            training: names(one.training)
              .filter(t => ['hp', 'might', 'guard', 'speed'].includes(t))
              .slice(0, 3),
            nick: typeof one.nick === 'string' ? cleanNick(one.nick) : '',
          },
        ]);
      }
  if (!all.length) return null;
  game.team = [];
  for (const [first, one] of all) {
    const kind = find(content, 'creatures', one.id);
    if (!kind) {
      game.asleep.push(one);
      continue;
    }
    one.id = kind.id;
    const can = learnable(content, one.id, one.level);
    one.moves = one.moves.filter(m => can.includes(m));
    if (!one.moves.length) one.moves = latest(content, one.id, one.level);
    (first && game.team.length < TEAM ? game.team : game.store).push(one);
  }
  game.uid = Math.max(...used);
  if (!game.team.length) game.team.push(game.store.shift() ?? newOwned(content, ++game.uid, FIRST, 5));
  for (const [id, n] of table(was.gifts)) if (whole(n, 1, 999)) game.gifts[id] = n;
  for (const [id, one] of table(was.journal))
    if (one && [one.met, one.trust, one.joined].every(n => whole(n, 0, 1e6)))
      game.journal[id] = { met: one.met, trust: Math.min(50, one.trust), joined: one.joined };
  for (const [id, q] of table(was.quests)) {
    const steps = content.quests.get(id)?.steps;
    const most = steps?.length ?? 1e3;
    if (q && whole(q.at, 0, most))
      game.quests[id] = {
        at: q.at,
        goal: whole(q.goal, 0, most) && (!steps || steps[q.goal]?.goal) ? q.goal : null,
        seen: whole(q.seen, 0, most) ? q.seen : null,
      };
  }
  for (const list of ['flags', 'taken', 'won']) game[list] = names(was[list]);
  game.time = Number.isFinite(was.time) ? Math.max(0, was.time) : 0;
  for (const [key, until] of table(was.resting)) if (Number.isFinite(until) && until < game.time + REST_TIME) game.resting[key] = until;
  const area = content.areas.get(was.area);
  if (area) {
    game.area = area.id;
    Object.assign(
      game,
      Number.isFinite(was.x) && Number.isFinite(was.y) && free(area, was.x, was.y) ? { x: was.x, y: was.y } : campOf(area),
    );
  }
  return game;
}

// What would fall asleep if a pack were switched off.
export const sleepers = (game, pack) => [...game.team, ...game.store].filter(one => one.id.startsWith(`${pack}:`)).length;
