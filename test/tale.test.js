import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FIRST, HOME, REST_TIME, advance, answer, arrive, campOf, challenge, goals, heading, inReach, isDone, meet, mend, mood, nearby, newGame, place, route, settleMatch, sleepers, take, talk, things, tile, toggleMove, walk, ways } from '../src/tale.js';
import { play } from '../src/battle.js';
import { loadPacks } from '../src/packs.js';
import { decide, view } from '../src/minds.js';
import { dice } from '../scripts/balance.mjs';
import { base, baseText } from '../testlib/base.js';

const marsh = fs.readFileSync(new URL('../examples/moonmarsh.json', import.meta.url), 'utf8'), { content } = base(), both = base(marsh).content, valley = content.areas.get(HOME), zero = () => 0, en = text => ({ en: text });
const at = (g, kind, id, c = content) => things(c, g).find(t => t.kind === kind && (!id || t.id === `base:${id}`)), kinds = show => show.map(s => s.do), ended = (over, trust = 0) => ({ over, wild: { trust } });
// A little content of its own, for what the base game doesn't use.
const own = (steps, more = {}) => base({ format: 1, id: 'my', version: '1.0.0', name: en('My'), authors: ['A'], license: 'CC0-1.0', quests: [{ id: 'my:q', name: en('Q'), start: { when: 'flag', flag: 'my:go' }, steps }], ...more }).content;
const started = c => { const g = newGame(c); g.flags.push('my:go'); return g; }, mine = (c, g) => g.quests['my:q'];

test('a new game starts beside the camp with one old friend', () => { const g = newGame(content); assert.deepEqual([g.area, g.team.length, g.team[0].id], [HOME, 1, FIRST]); assert.ok(Math.hypot(g.x - campOf(valley).x, g.y - campOf(valley).y) === 1); assert.equal(tile(valley, g.x, g.y), 'path'); assert.equal(tile(valley, -5, -5), null); });
test('walking stops at what can’t be crossed, and slides along it', () => {
  const g = newGame(content); Object.assign(g, { x: 1, y: 3 }); assert.equal(walk(content, g, -0.5, 0), null); assert.equal(g.x, 1); walk(content, g, -0.5, 0.2); assert.deepEqual([g.x, g.y], [1, 3.2]);
  walk(content, g, 0.2, 0); assert.equal(g.x, 1.2);
});
test('walking off the edge says which way', () => {
  const g = newGame(content); Object.assign(g, { x: 14, y: 0.05 }); assert.equal(walk(content, g, 0, -0.1), 'north'); assert.equal(walk(content, g, 0, 0.1), null); Object.assign(g, { x: 34.95, y: 20 }); assert.equal(walk(content, g, 0.1, 0), 'east');
  const m = newGame(both); arrive(both, m, 'moonmarsh:marsh', 'north'); assert.deepEqual([m.area, m.y], ['moonmarsh:marsh', 11]); assert.equal(walk(both, m, 0, 0.1), 'south'); Object.assign(m, { x: 3, y: 3 }); assert.equal(walk(both, m, -0.1, 0), null);
});
test('walking out to the west', () => { const c = own([{ rest: true }], { areas: [{ id: 'my:a', name: en('A'), sky: ['#112233', '#112233'], level: [1, 2], legend: { C: 'camp', '#': 'trees' }, map: ['###', 'CCC', '###'], link: { from: HOME, side: 'east' } }] }), g = newGame(c); arrive(c, g, 'my:a', 'east'); assert.deepEqual([g.x, g.y], [0, 1]); assert.equal(walk(c, g, -0.1, 0), 'west'); arrive(c, g, HOME, 'west'); assert.equal(g.x, 35); });
test('areas hang together, there and back, and a new one starts at its camp', () => {
  assert.deepEqual(ways(both, HOME, 'north'), ['moonmarsh:marsh']); assert.deepEqual(ways(both, 'moonmarsh:marsh', 'south'), [HOME]); assert.deepEqual(ways(both, 'moonmarsh:marsh', 'north'), []); assert.deepEqual(ways(content, HOME, 'north'), []);
  const g = newGame(both); arrive(both, g, 'moonmarsh:marsh'); assert.deepEqual({ x: g.x, y: g.y }, campOf(both.areas.get('moonmarsh:marsh'))); arrive(both, g, 'moonmarsh:marsh', 'south'); assert.deepEqual({ x: g.x, y: g.y }, campOf(both.areas.get('moonmarsh:marsh')), 'no door on that side');
});
test('the way to anything in the valley can be found and walked', () => {
  const g = newGame(content);
  for (const thing of things(content, g)) { const way = route(valley, g, thing); assert.ok(way, thing.id); let last = { x: g.x, y: g.y }; for (const step of way) { assert.equal(Math.abs(step.x - last.x) + Math.abs(step.y - last.y), 1); assert.ok(tile(valley, step.x, step.y)); last = step; } assert.ok(Math.hypot(last.x - thing.x, last.y - thing.y) <= 1, thing.id); }
  assert.deepEqual(route(valley, { x: 3, y: 4 }, { x: 3, y: 4 }), []); assert.equal(route(valley, g, { x: 0, y: 0 }), null);
});
test('who is near, and in what direction', () => {
  const g = newGame(content); assert.equal(inReach(content, g).kind, 'camp'); const list = nearby(content, g); assert.ok(list.every((one, i) => !i || one.far >= list[i - 1].far)); Object.assign(g, { x: 24, y: 6 }); assert.equal(inReach(content, g), null);
  assert.deepEqual([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => heading(x, y)), ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast']);
});
test('gifts are picked up once', () => { const g = newGame(content), one = at(g, 'gifts', 'candle_biscuit'); take(g, one); assert.equal(g.gifts['base:candle_biscuit'], 1); assert.equal(at(g, 'gifts', 'candle_biscuit'), undefined); });

// ---- The story, played to the end both ways
const winRival = (g, id) => settleMatch(content, g, ended({ winner: 0, how: 'dozed' }), content.rivals.get(id).team, { rival: id });
function story(choice) {
  const g = newGame(content), first = advance(content, g); assert.deepEqual(kinds(first), ['quest', 'say', 'say', 'give', 'give']); assert.deepEqual(advance(content, g), []); assert.match(goals(content, g)[0].text.en, /Wenna/);
  assert.deepEqual(kinds(talk(content, g, 'base:idris')), ['say'], 'not his turn yet'); assert.equal(talk(content, g, 'base:wenna').length, 2); assert.equal(talk(content, g, 'base:wenna')[0].text.en, 'Mind the nets. Mist bruises.'); talk(content, g, 'base:idris'); assert.match(goals(content, g)[0].text.en, /trust/);
  const thing = at(g, 'creatures', 'tumbelisk'); settleMatch(content, g, ended({ winner: 0, how: 'joined' }), [{ level: 4 }], { thing }); assert.match(goals(content, g)[0].text.en, /bridge/);
  assert.deepEqual(kinds(talk(content, g, 'base:corin')), ['say', 'fight']); assert.deepEqual(advance(content, g), []); const lost = settleMatch(content, g, ended({ winner: 1, how: 'dozed' }), [{ level: 5 }], { rival: 'base:corin_dawn' }); assert.deepEqual([lost.won, lost.news, lost.show], [false, [], []]); assert.deepEqual({ x: g.x, y: g.y }, campOf(valley));
  assert.deepEqual(kinds(talk(content, g, 'base:corin')), ['fight'], 'he can be asked again'); assert.deepEqual(kinds(winRival(g, 'base:corin_dawn').show), ['say']);
  const asked = talk(content, g, 'base:wenna'); assert.deepEqual(kinds(asked), ['ask']); assert.deepEqual(kinds(advance(content, g)), []); assert.deepEqual(kinds(advance(content, g, { asked: true })), ['ask']); assert.deepEqual(kinds(talk(content, g, 'base:juno')), ['ask']); assert.equal(asked[0].options.length, 2);
  assert.deepEqual(kinds(answer(content, g, 'base:one_notch', choice)), ['say', 'say', 'give']); const met = talk(content, g, 'base:marisol'); assert.deepEqual(kinds(met), ['say', 'fight']); assert.deepEqual(kinds(winRival(g, 'base:marisol_dawn').show), ['say', 'done']);
  assert.ok(isDone(content, g, 'base:one_notch')); assert.equal(goals(content, g)[0].done, true); return { g, met: met[0].text.en };
}
test('the story of the valley can be finished, and what you chose is seen and heard', () => {
  const wound = story(0), still = story(1); assert.notEqual(wound.met, still.met); assert.ok(mood(content, wound.g).mist < mood(content, still.g).mist); assert.equal(mood(content, wound.g).ground.crop, '#f2c04a'); assert.deepEqual(mood(content, still.g).sky, valley.sky);
  assert.notEqual(talk(content, wound.g, 'base:idris')[0].text.en, talk(content, still.g, 'base:idris')[0].text.en); assert.ok(wound.g.gifts['base:sun_toffee']); assert.ok(!still.g.gifts['base:sun_toffee']); assert.equal(valley.sky[0], '#6d7fc4', 'the pack itself doesn’t change');
});
test('an area may say nothing of mist or change', () => { const c = own([{ rest: true }], { areas: [{ id: 'my:a', name: en('A'), sky: ['#112233', '#112233'], level: [1, 2], legend: { C: 'camp' }, map: ['C', 'C', 'C'] }] }), g = newGame(c); arrive(c, g, 'my:a'); assert.deepEqual(mood(c, g), { sky: ['#112233', '#112233'], mist: 0, ground: {} }); });
test('quests: what can start or end a wait', () => {
  const until = (cond, act) => { const c = own([{ until: cond }, { say: en('yes') }]), g = started(c); const yes = () => advance(c, g).some(s => s.text?.en === 'yes'); assert.ok(!yes(), JSON.stringify(cond)); act(g, c); assert.ok(yes(), JSON.stringify(cond)); };
  until({ when: 'recruited', creature: 'base:gnomule' }, g => { g.journal['base:gnomule'] = { met: 1, trust: 0, joined: 1 }; }); until({ when: 'won', rival: 'base:corin_dawn' }, g => g.won.push('base:corin_dawn')); until({ when: 'level', level: 9 }, g => { g.team[0].level = 9; }); until({ when: 'flag', flag: 'my:x' }, g => g.flags.push('my:x'));
  until({ when: 'finished', quest: 'base:one_notch' }, (g, c) => { g.quests['base:one_notch'] = { at: c.quests.get('base:one_notch').steps.length, goal: null }; });
});
test('a quest that hasn’t begun isn’t done', () => assert.equal(isDone(content, newGame(content), 'base:one_notch'), false));
test('quests: flags, resting, skipping, and a match already won', () => {
  const c = own([{ set: 'my:done' }, { set: 'my:done' }, { rest: true }, { if: '!my:done', say: en('no') }, { fight: 'base:corin_dawn' }, { say: en('after') }]), g = started(c); Object.assign(g, { x: 20, y: 20 }); g.won.push('base:corin_dawn'); assert.deepEqual(advance(c, g).filter(s => s.do === 'say').at(-1).text.en, 'after'); assert.equal(g.flags.filter(f => f === 'my:done').length, 1); assert.deepEqual({ x: g.x, y: g.y }, campOf(valley));
});
test('quests: a question from someone is asked again by them only', () => { const c = own([{ by: 'base:juno', ask: { text: en('?'), options: [{ text: en('a'), set: 'my:a' }, { text: en('b'), set: 'my:b' }] } }]), g = started(c); advance(c, g); assert.ok(!kinds(talk(c, g, 'base:corin')).includes('ask')); assert.deepEqual(kinds(talk(c, g, 'base:juno')), ['ask']); assert.ok(kinds(answer(c, g, 'my:q', 1)).includes('done')); assert.ok(g.flags.includes('my:b')); });
test('someone with no line that fits says their last', () => { const c = own([{ rest: true }], { people: [{ id: 'my:p', name: en('P'), look: content.people.get('base:juno').look, lines: [{ if: 'my:x', say: en('x') }, { if: 'my:y', say: en('y') }] }] }); const g = newGame(c); advance(c, g); assert.equal(talk(c, g, 'my:p')[0].text.en, 'y'); });

// ---- Matches
test('meeting a creature: its level is the area’s, and old trust counts', () => {
  const g = newGame(content), thing = at(g, 'creatures', 'brindew'); g.journal[thing.id] = { met: 1, trust: 40, joined: 0 }; const m = meet(content, g, thing, n => n - 1); assert.equal(m.foes[0].level, 5); assert.equal(m.state.wild.trust, 40); assert.equal(g.journal[thing.id].met, 2); assert.equal(meet(content, g, thing, zero).foes[0].level, 3); assert.equal(m.state.wild.gift, 'base:dew_jelly');
  const coil = meet(content, g, { id: 'base:smokoil', key: 'k' }, zero); assert.equal(coil.state.wild.likes[0].type, 'kiln'); const bare = structuredClone(content.creatures.get('base:brindew')); delete bare.gift; assert.equal(meet({ ...content, creatures: new Map([...content.creatures, ['base:brindew', bare]]) }, g, thing, zero).state.wild.gift, null);
});
test('after a match: experience for the team, a little less for those at home, trust kept up to fifty', () => {
  const g = newGame(content), thing = at(g, 'creatures', 'brindew'), home = { ...structuredClone(g.team[0]), uid: 9 }; g.store.push(home); const r = settleMatch(content, g, ended({ winner: 0, how: 'dozed' }, 90), [{ level: 5 }], { thing }); assert.deepEqual([g.team[0].xp, home.xp, r.news.length], [50, 38, 0]); assert.equal(g.journal[thing.id].trust, 50);
  assert.equal(at(g, 'creatures', 'brindew'), undefined, 'it rests'); g.time += REST_TIME; assert.ok(at(g, 'creatures', 'brindew'));
  const big = settleMatch(content, g, ended({ winner: 0, how: 'dozed' }), [{ level: 5 }, { level: 5 }], { rival: 'base:corin_dawn' }); assert.equal(big.news[0].level, 6); assert.equal(g.team[0].xp, 100); assert.ok(g.won.includes('base:corin_dawn'));
  const gone = settleMatch(content, g, ended({ winner: null, how: 'gone' }, 20), [{ level: 5 }], { thing }); assert.deepEqual([gone.won, gone.joined, g.journal[thing.id].trust], [false, null, 20]);
});
test('a new friend joins the team, or the store when that is full', () => { const g = newGame(content), thing = at(g, 'creatures', 'larkspurt'); for (let i = 0; i < 4; i++) settleMatch(content, g, ended({ winner: 0, how: 'joined' }), [{ level: 3 }], { thing }); assert.deepEqual([g.team.length, g.store.length, g.journal[thing.id].joined, g.journal[thing.id].met], [4, 1, 4, 2]); assert.equal(new Set([...g.team, ...g.store].map(o => o.uid)).size, 5); });
test('a match with nothing at stake leaves only experience', () => { const g = newGame(content); assert.equal(settleMatch(content, g, ended({ winner: 0, how: 'dozed' }), [{ level: 5 }]).won, true); assert.deepEqual(g.won, []); });
// A player who isn't clever: waits to win trust, fights when it is a rival.
test('a plain player can win trust, and beat both rivals, without grinding', () => {
  const run = seed => {
    const pick = dice(seed), g = newGame(content); g.gifts = { 'base:seed_cake': 2, 'base:dew_jelly': 2, 'base:honey_crumb': 1 };
    const fight = (m, options, calm) => { let s = m.state; while (!s.over) { let a = decide(view(s, 0, pick), 0, 'normal', pick); if (calm && !s.need[0]) a = s.wild.trust >= 100 ? { do: 'invite' } : !s.wild.gifted && g.gifts[s.wild.gift] ? { do: 'gift', gift: s.wild.gift } : { do: 'rest' }; s = play(s, a, decide(view(s, 1, pick), 1, 'normal', pick)).state; } return settleMatch(content, g, s, m.foes, options); };
    let matches = 0; const wild = (name, calm) => { matches++; const thing = things(content, { ...g, resting: {} }).find(t => t.id === `base:${name}`); return fight(meet(content, g, thing, pick), { thing }, calm); };
    while (!wild('tumbelisk', true).joined && matches < 20); while (!wild('brindew', true).joined && matches < 20); while (!wild('larkspurt', true).joined && matches < 40) wild('gnomule', false);
    for (const id of ['corin_dawn', 'marisol_dawn']) while (matches < 60) { matches++; if (fight(challenge(content, g, `base:${id}`, pick), { rival: `base:${id}` }).won) break; wild('hushwick', false); }
    return { matches, level: g.team[0].level, won: g.won.length };
  };
  const runs = Array.from({ length: 12 }, (_, i) => run(i + 1)); for (const r of runs) assert.equal(r.won, 2, JSON.stringify(r)); const mean = runs.reduce((sum, r) => sum + r.matches, 0) / runs.length; assert.ok(mean < 25, `${mean} matches`); if (process.env.SHOW) console.log(runs);
});

// ---- The team
test('moving creatures between team and store', () => {
  const g = newGame(content), add = (list, uid) => list.push({ ...g.team[0], uid }); assert.equal(place(g, 1, null), false, 'never an empty team'); assert.equal(place(g, 1, 3), false); add(g.team, 2); add(g.store, 3); assert.ok(place(g, 2, 0)); assert.deepEqual(g.team.map(o => o.uid), [2, 1]);
  assert.equal(place(g, 3, null), false); assert.ok(place(g, 3, 0)); assert.deepEqual([g.team.map(o => o.uid), g.store.map(o => o.uid)], [[3, 1], [2]]); assert.ok(place(g, 2, 2)); assert.equal(g.team.length, 3); assert.ok(place(g, 1, null)); assert.deepEqual(g.store.map(o => o.uid), [1]);
});
test('changing moves: four at most, one at least, only what it knows', () => {
  const one = newGame(content).team[0]; one.level = 12; one.moves = ['base:pot_knock']; assert.equal(toggleMove(content, one, 'base:pot_knock'), false); assert.equal(toggleMove(content, one, 'base:downpour'), false);
  for (const m of ['glaze_over', 'brick_toss', 'drip_tap']) assert.ok(toggleMove(content, one, `base:${m}`)); assert.equal(toggleMove(content, one, 'base:hot_crumbs'), false); assert.ok(toggleMove(content, one, 'base:pot_knock')); assert.ok(toggleMove(content, one, 'base:hot_crumbs'));
  const match = ['base:pot_knock']; assert.ok(toggleMove(content, one, 'base:firing_day', match, 20, 'base:brockiln')); assert.equal(match.length, 2);
});

// ---- Saving
const through = (g, c = content) => mend(c, JSON.parse(JSON.stringify(g)));
test('a saved game comes back the same', () => { const { g } = story(0); g.team[0].match = ['base:pot_knock']; g.team[0].training = ['hp']; g.time = 100; g.resting = { a: 120 }; assert.deepEqual(through(g), g); const plain = newGame(content); assert.deepEqual(through(plain), plain); });
test('without its pack a creature sleeps, and wakes with everything it knew', () => {
  const g = newGame(both), thing = { id: 'moonmarsh:bitternight', key: 'k' }; settleMatch(both, g, ended({ winner: 0, how: 'joined' }), [{ level: 6 }], { thing }); arrive(both, g, 'moonmarsh:marsh'); advance(both, g); const bird = structuredClone(g.team[1]); assert.equal(sleepers(g, 'moonmarsh'), 1);
  const without = through(g); assert.deepEqual([without.asleep, without.team.length, without.area], [[bird], 1, HOME]); assert.ok(without.quests['moonmarsh:quiet_please']); const back = through(without, both); assert.deepEqual([...back.team, ...back.store].find(o => o.uid === bird.uid), bird); assert.equal(back.asleep.length, 0);
  const alone = structuredClone(g); alone.team = [bird]; const helped = through(alone); assert.equal(helped.team[0].id, FIRST); assert.notEqual(helped.team[0].uid, bird.uid);
  const kept = structuredClone(g); kept.team = [bird]; kept.store = [g.team[0]]; assert.deepEqual(through(kept).team.map(o => o.uid), [1]);
});
test('a creature under an old name, or without its moves, still wakes', () => {
  const c = loadPacks([baseText, JSON.stringify({ ...JSON.parse(marsh), aliases: { 'moonmarsh:old_bird': 'moonmarsh:bitternight' } })]).content, g = newGame(c); g.team[0].id = 'moonmarsh:old_bird'; g.team[0].moves = ['gone:x']; const one = through(g, c).team[0]; assert.equal(one.id, 'moonmarsh:bitternight'); assert.ok(one.moves.length > 0);
});
test('junk is not a saved game, and damage is repaired', () => {
  for (const junk of [null, 7, 'x', {}, { v: 2 }, { v: 1 }, { v: 1, team: [] }, { v: 1, team: [null, 7, { id: 3 }, { id: 'a', uid: 0 }, { id: 'a', uid: 1, level: 99 }] }]) assert.equal(mend(content, junk), null, JSON.stringify(junk));
  const g = newGame(content), worse = { ...structuredClone(g), team: [{ ...g.team[0], xp: 1e9, training: ['magic', 'hp'], nick: 7, match: 7, moves: 7 }, g.team[0]], store: Array.from({ length: 2 }, (_, i) => ({ ...g.team[0], uid: 5 + i })), gifts: { a: -1, b: 2 }, journal: { a: null, b: { met: 'x' }, c: { met: 1, trust: 90, joined: 0 } }, quests: { a: null, b: { at: 3 }, 'base:one_notch': { at: 999 } }, flags: ['ok', 7], taken: 'x', time: -4, resting: { a: 1e9, b: 'x', c: 3 }, x: 0, y: 0 }, m = mend(content, worse);
  assert.deepEqual([m.team.length, m.team[0].xp, m.team[0].training, m.team[0].nick, m.team[0].match], [1, 0, ['hp'], '', null]); assert.ok(m.team[0].moves.length); assert.deepEqual([m.gifts, m.flags, m.taken, m.time, m.resting, m.uid], [{ b: 2 }, ['ok'], [], 0, { c: 3 }, 6]); assert.equal(m.journal.c.trust, 50); assert.equal(m.journal.b, undefined); assert.deepEqual(Object.keys(m.quests), ['b']); assert.deepEqual({ x: m.x, y: m.y }, campOf(valley));
  assert.deepEqual(mend(content, { ...g, gifts: [1], journal: null, quests: 7 }).gifts, {}); assert.deepEqual({ ...mend(content, { ...g, x: 'a' }) }.x, campOf(valley).x); assert.equal(mend(content, { ...g, quests: { 'base:one_notch': { at: 5, goal: 0, seen: 5 } } }).quests['base:one_notch'].goal, null); const many = mend(content, { ...g, team: Array.from({ length: 6 }, (_, i) => ({ ...g.team[0], uid: i + 1 })) }); assert.deepEqual([many.team.length, many.store.length], [4, 2]);
});
