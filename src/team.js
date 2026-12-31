import { LEVEL_CAP, makeFighter } from './battle.js';
import { crc32, find } from './packs.js';
// The creatures a player keeps, how they grow, and team codes.
// owned: { uid, id, level, xp, moves, match, training, nick }. match: the moves for level 20 matches, or null.
export const MATCH_LEVEL = 20;
export const TRAINED = ['hp', 'might', 'guard', 'speed'];
export const TRAINS_AT = [10, 15, 20];
const uniq = ids => [...new Set(ids)];

// Every move a creature may know at a level, oldest first, with what its younger form could learn.
export function learnable(content, id, level) {
  const line = [id];
  for (const at of line)
    for (const [young, { grows }] of content.creatures) if (grows?.to === at && !line.includes(young)) line.push(young);
  return uniq(
    line
      .flatMap(one => find(content, 'creatures', one).moves)
      .filter(([at]) => at <= level)
      .sort((a, b) => a[0] - b[0])
      .map(([, move]) => move),
  );
}

export const latest = (content, id, level) => learnable(content, id, level).slice(-4);
export function grown(content, id, level) {
  const seen = [id];
  for (const at of seen) {
    const { grows } = find(content, 'creatures', at);
    if (grows && level >= grows.level && !seen.includes(grows.to)) seen.push(grows.to);
  }
  return seen.at(-1);
}

export const newOwned = (content, uid, id, level) => ({
  uid,
  id,
  level,
  xp: 0,
  moves: latest(content, id, level),
  match: null,
  training: [],
  nick: '',
});

export const needed = level => 40 * level;
export const wildXp = (foe, own) => Math.round(10 * foe * Math.min(2, Math.max(0.25, 1 + 0.15 * (foe - own))));
// Gives experience. Says what came of it: { levels, learned, grew }.
export function gain(content, owned, xp) {
  const news = { levels: 0, learned: [], grew: null };
  owned.xp += xp;
  while (owned.level < LEVEL_CAP && owned.xp >= needed(owned.level)) {
    const before = learnable(content, owned.id, owned.level);
    owned.xp -= needed(owned.level);
    owned.level++;
    news.levels++;
    news.learned.push(...learnable(content, owned.id, owned.level).filter(m => !before.includes(m)));
  }
  if (owned.level === LEVEL_CAP) owned.xp = 0;
  const bigger = news.levels ? grown(content, owned.id, owned.level) : owned.id;
  if (bigger !== owned.id) {
    news.grew = bigger;
    news.learned.push(...learnable(content, bigger, owned.level).filter(m => !learnable(content, owned.id, owned.level).includes(m)));
    owned.id = bigger;
  }
  news.learned = uniq(news.learned);
  owned.moves.push(...news.learned.slice(0, 4 - owned.moves.length));
  return news;
}

const bare = id => id.split(':')[1];
// A creature that never grows is small like the others until the level at which they grow.
const SMALL = 0.82;
const smaller = (content, { id, grows }, level) =>
  level < 12 && !grows && ![...content.creatures.values()].some(one => one.grows?.to === id);
export function fighterOf(content, { id, level, moves, training }) {
  const kind = find(content, 'creatures', id);
  const size = smaller(content, kind, level) ? SMALL : 1;
  const { types, stats, trait } = kind;
  const more = training.slice(0, TRAINS_AT.filter(at => level >= at).length);
  const wise = trait ? find(content, 'traits', trait) : null;
  return makeFighter({
    creature: id,
    level,
    types: types.map(bare),
    stats: Object.fromEntries(TRAINED.map(name => [name, Math.round(stats[name] * size) + 4 * more.filter(t => t === name).length])),
    moves: moves.map(m => {
      const move = find(content, 'moves', m);
      return {
        id: m,
        type: bare(move.type),
        power: move.power ?? 0,
        breath: move.breath,
        priority: move.priority ?? 0,
        effects: move.effects,
      };
    }),
    trait: wise && { id: trait, hook: wise.hook, effects: wise.effects, immune: wise.immune },
  });
}

// The same creature as it stands in a level 20 match.
export function forMatch(content, { id, moves, match, training, nick }) {
  const at = grown(content, id, MATCH_LEVEL);
  const can = learnable(content, at, MATCH_LEVEL);
  const mine = (match ?? moves).filter(m => can.includes(m));
  return {
    id: at,
    level: MATCH_LEVEL,
    moves: uniq([...mine, ...(match && mine.length ? [] : can.reverse())]).slice(0, 4),
    training: training.slice(0, 3),
    nick,
  };
}

export const cleanNick = text => [...text.replace(/[\p{C}<>]/gu, '').trim()].slice(0, 12).join('');

// ---- Team codes: HL1.<bytes as base64url>, with a checksum. A code only says which creatures and moves; what
// they are worth always comes from this computer's own packs.
const RULES = 1;
export function encodeTeam(content, packs, team) {
  const all = team.map(one => forMatch(content, one));
  const ids = uniq(
    all
      .flatMap(({ id, moves }) => [id, ...moves, find(content, 'creatures', id).trait ?? 'base:'])
      .flatMap(id => [id.split(':')[0], ...(content.touched.get(id) ?? [])]),
  ).sort();
  const out = [];
  const number = n => {
    while (n > 127) {
      out.push((n & 127) | 128);
      n >>>= 7;
    }
    out.push(n);
  };
  const four = n => {
    for (const by of [24, 16, 8, 0]) out.push((n >>> by) & 255);
  };
  const words = text => {
    const bytes = new TextEncoder().encode(text);
    number(bytes.length);
    out.push(...bytes);
  };
  const item = (kind, id) => {
    number(ids.indexOf(id.split(':')[0]));
    number(find(content, kind, id).num);
  };
  for (const n of [1, RULES, MATCH_LEVEL, ids.length]) number(n);
  for (const id of ids) {
    const { version, hash } = packs.find(p => p.id === id);
    const [major, minor] = version.split('.').map(Number);
    words(id);
    number(major);
    number(minor);
    four(hash);
  }
  number(all.length);
  for (const { id, moves, training, nick } of all) {
    item('creatures', id);
    number(0);
    number(moves.length);
    for (const move of moves) item('moves', move);
    number(training.length);
    for (const t of training) number(TRAINED.indexOf(t));
    words(nick);
  }
  four(crc32(out));
  return (
    'HL1.' +
    btoa(String.fromCharCode(...out))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '')
  );
}

// Answers { team } or { error: { key, gaps } }. Checked in this order: whole, version, packs, then each creature.
export function decodeTeam(content, packs, text) {
  const no = (key, gaps = {}) => ({ error: { key, gaps } });
  const code = text.replace(/\s/g, '');
  const inner = /^HL1\.([\w-]+)$/.exec(code)?.[1];
  if (/^HL([2-9]|\d\d)\./.test(code)) return no('codeNewer');
  let bytes; // nothing between HL1. and the end is caught here too
  try {
    bytes = [...atob(inner.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0));
  } catch {
    return no('codeCut');
  }
  const body = bytes.slice(0, -4);
  const sum = bytes.slice(-4).reduce((all, b) => all * 256 + b, 0);
  if (!body.length || crc32(body) !== sum) return no('codeCut');
  let at = 0;
  const number = () => {
    let n = 0;
    let by = 1;
    let b;
    do {
      b = body[at++] ?? 0;
      n += (b & 127) * by;
      by *= 128;
    } while (b > 127);
    return n;
  };
  const four = () => ((at += 4), body.slice(at - 4, at).reduce((all, b) => all * 256 + b, 0));
  const words = () => {
    const n = number();
    at += n;
    return new TextDecoder().decode(Uint8Array.from(body.slice(at - n, at)));
  };
  if (number() !== 1 || number() !== RULES) return no('codeNewer');
  if (number() !== MATCH_LEVEL) return no('codeBroken');
  const count = number();
  const ids = [];
  if (count > 32) return no('codeBroken');
  for (let i = 0; i < count; i++) {
    const id = words().slice(0, 24);
    const version = `${number()}.${number()}`;
    const hash = four();
    const have = packs.find(p => p.id === id && p.state === 'on');
    if (!have) return no('codeNeedsPack', { id, version });
    if (have.hash !== hash) return no('codeOtherPack', { id, version, mine: have.version });
    ids.push(id);
  }
  const item = kind => {
    const pack = ids[number()];
    const num = number();
    for (const [id, one] of content[kind]) if (one.num === num && id.split(':')[0] === pack) return id;
    return null;
  };
  const size = number();
  const team = [];
  if (size < 1 || size > 4) return no('codeBroken');
  for (let i = 0; i < size; i++) {
    const id = item('creatures');
    number();
    const moves = Array.from({ length: Math.min(5, number()) }, () => item('moves'));
    const training = Array.from({ length: Math.min(4, number()) }, () => TRAINED[number()]);
    const nick = cleanNick(words());
    const legal =
      id &&
      grown(content, id, MATCH_LEVEL) === id &&
      moves.length >= 1 &&
      moves.length <= 4 &&
      uniq(moves).length === moves.length &&
      moves.every(m => learnable(content, id, MATCH_LEVEL).includes(m)) &&
      training.length <= 3 &&
      !training.includes(undefined);
    if (!legal) return no('codeIllegal', { n: i + 1 });
    team.push({ id, level: MATCH_LEVEL, moves, training, nick });
  }
  return at === body.length ? { team } : no('codeBroken');
}
