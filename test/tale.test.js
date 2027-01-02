import { test, assert } from '../testlib/soft.js';
import {
  FIRST,
  HOME,
  REST_TIME,
  advance,
  answer,
  arrive,
  beside,
  campOf,
  challenge,
  chapterOf,
  fates,
  goals,
  heading,
  inReach,
  isDone,
  meet,
  mend,
  mood,
  nearby,
  newGame,
  place,
  route,
  settleMatch,
  sleepers,
  take,
  talk,
  things,
  tile,
  toggleMove,
  walk,
  ways,
} from '../src/tale.js';
import { play } from '../src/battle.js';
import { loadPacks } from '../src/packs.js';
import { decide, view } from '../src/minds.js';
import { latest } from '../src/team.js';
import { dice } from '../testlib/balance.js';
import { journey } from '../testlib/journey.js';
import { base, baseText, marshText } from '../testlib/base.js';

const marsh = marshText;
const { content } = base();
const both = base(marsh).content;
const valley = content.areas.get(HOME);
const zero = () => 0;
const en = text => ({ en: text });
const at = (g, kind, id, c = content) => things(c, g).find(t => t.kind === kind && (!id || t.id === `base:${id}`));
const kinds = show => show.map(s => s.do);
const ended = (over, trust = 0) => ({ over, wild: { trust } });
// A little content of its own, for what the base game doesn't use.
const own = (steps, more = {}) =>
  base({
    format: 1,
    id: 'my',
    version: '1.0.0',
    name: en('My'),
    authors: ['A'],
    license: 'CC0-1.0',
    quests: [{ id: 'my:q', name: en('Q'), start: { when: 'flag', flag: 'my:go' }, steps }],
    ...more,
  }).content;
const started = c => {
  const g = newGame(c);
  g.flags.push('my:go');
  return g;
};

const mine = (c, g) => g.quests['my:q'];

test('a new game starts beside the camp with one old friend', () => {
  const g = newGame(content);
  assert.deepEqual([g.area, g.team.length, g.team[0].id], [HOME, 1, FIRST]);
  assert.ok(Math.hypot(g.x - campOf(valley).x, g.y - campOf(valley).y) === 1);
  assert.equal(tile(valley, g.x, g.y), 'path');
  assert.equal(tile(valley, -5, -5), null);
});

test('walking stops at what can’t be crossed, and slides along it', () => {
  const g = newGame(content);
  Object.assign(g, { x: 1, y: 3 });
  assert.equal(walk(content, g, -0.5, 0), null);
  assert.equal(g.x, 1);
  walk(content, g, -0.5, 0.2);
  assert.deepEqual([g.x, g.y], [1, 3.2]);
  walk(content, g, 0.2, 0);
  assert.equal(g.x, 1.2);
});

test('walking off the edge says which way', () => {
  const g = newGame(content);
  Object.assign(g, { x: 14, y: 0.05 });
  assert.equal(walk(content, g, 0, -0.1), 'north');
  assert.equal(walk(content, g, 0, 0.1), null);
  Object.assign(g, { x: 34.95, y: 20 });
  assert.equal(walk(content, g, 0.1, 0), 'east');
  const m = newGame(both);
  arrive(both, m, 'moonmarsh:marsh', 'north');
  assert.deepEqual([m.area, m.y], ['moonmarsh:marsh', 11]);
  assert.equal(walk(both, m, 0, 0.1), 'south');
  Object.assign(m, { x: 3, y: 3 });
  assert.equal(walk(both, m, -0.1, 0), null);
});

test('walking out to the west', () => {
  const c = own([{ rest: true }], {
    areas: [
      {
        id: 'my:a',
        name: en('A'),
        sky: ['#112233', '#112233'],
        level: [1, 2],
        legend: { C: 'camp', '#': 'trees' },
        map: ['###', 'CCC', '###'],
        link: { from: HOME, side: 'east' },
      },
    ],
  });
  const g = newGame(c);
  arrive(c, g, 'my:a', 'east');
  assert.deepEqual([g.x, g.y], [0, 1]);
  assert.equal(walk(c, g, -0.1, 0), 'west');
  arrive(c, g, HOME, 'west');
  assert.equal(g.x, 35);
});

test('areas hang together, there and back, and a new one starts at its camp', () => {
  assert.deepEqual(ways(both, HOME, 'north', newGame(both)), ['moonmarsh:marsh']);
  assert.deepEqual(ways(both, 'moonmarsh:marsh', 'south', newGame(both)), [HOME]);
  assert.deepEqual(ways(both, 'moonmarsh:marsh', 'north', newGame(both)), []);
  assert.deepEqual(ways(content, HOME, 'north', newGame(content)), []);
  const g = newGame(both);
  arrive(both, g, 'moonmarsh:marsh');
  assert.deepEqual({ x: g.x, y: g.y }, campOf(both.areas.get('moonmarsh:marsh')));
  arrive(both, g, 'moonmarsh:marsh', 'south');
  assert.deepEqual({ x: g.x, y: g.y }, campOf(both.areas.get('moonmarsh:marsh')), 'no door on that side');
});

test('the way to anything in the valley can be found and walked', () => {
  const g = newGame(content);
  for (const thing of things(content, g)) {
    const way = route(valley, g, thing);
    assert.ok(way, thing.id);
    let last = { x: g.x, y: g.y };
    for (const step of way) {
      assert.equal(Math.abs(step.x - last.x) + Math.abs(step.y - last.y), 1);
      assert.ok(tile(valley, step.x, step.y));
      last = step;
    }
    assert.ok(Math.hypot(last.x - thing.x, last.y - thing.y) <= 1, thing.id);
  }
  assert.deepEqual(route(valley, { x: 3, y: 4 }, { x: 3, y: 4 }), []);
  assert.equal(route(valley, g, { x: 0, y: 0 }), null);
});

test('who is near, and in what direction', () => {
  const g = newGame(content);
  assert.equal(inReach(content, g).kind, 'camp');
  const list = nearby(content, g);
  assert.ok(list.every((one, i) => !i || one.far >= list[i - 1].far));
  Object.assign(g, { x: 24, y: 6 });
  assert.equal(inReach(content, g), null);
  assert.deepEqual(
    [
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
    ].map(([x, y]) => heading(x, y)),
    ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'],
  );
});

test('gifts are picked up once', () => {
  const g = newGame(content);
  const one = at(g, 'gifts', 'candle_biscuit');
  take(g, one);
  assert.equal(g.gifts['base:candle_biscuit'], 1);
  assert.equal(at(g, 'gifts', 'candle_biscuit'), undefined);
});

// ---- The story, played to the end both ways
const winRival = (g, id) => settleMatch(content, g, ended({ winner: 0, how: 'dozed' }), content.rivals.get(id).team, { rival: id });
function story(choice) {
  const g = newGame(content);
  const first = advance(content, g);
  assert.deepEqual(kinds(first), ['quest', 'say', 'say', 'give', 'give']);
  assert.deepEqual(advance(content, g), []);
  assert.match(goals(content, g)[0].text.en, /Wenna/);
  assert.deepEqual(kinds(talk(content, g, 'base:idris')), ['say'], 'not his turn yet');
  assert.equal(talk(content, g, 'base:wenna').length, 2);
  assert.equal(talk(content, g, 'base:wenna')[0].text.en, 'Mind the nets. Mist bruises.');
  talk(content, g, 'base:idris');
  assert.match(goals(content, g)[0].text.en, /trust/);
  const thing = at(g, 'creatures', 'tumbelisk');
  settleMatch(content, g, ended({ winner: 0, how: 'joined' }), [{ level: 4 }], { thing });
  assert.match(goals(content, g)[0].text.en, /bridge/);
  assert.deepEqual(kinds(talk(content, g, 'base:corin')), ['say', 'fight']);
  assert.deepEqual(advance(content, g), []);
  const lost = settleMatch(content, g, ended({ winner: 1, how: 'dozed' }), [{ level: 5 }], { rival: 'base:corin_dawn' });
  assert.deepEqual([lost.won, lost.news, lost.show], [false, [], []]);
  assert.deepEqual({ x: g.x, y: g.y }, campOf(valley));
  assert.deepEqual(kinds(talk(content, g, 'base:corin')), ['fight'], 'he can be asked again');
  assert.deepEqual(kinds(winRival(g, 'base:corin_dawn').show), ['say']);
  const asked = talk(content, g, 'base:wenna');
  assert.deepEqual(kinds(asked), ['ask']);
  assert.deepEqual(kinds(advance(content, g)), []);
  assert.deepEqual(kinds(advance(content, g, { asked: true })), ['ask']);
  assert.deepEqual(kinds(talk(content, g, 'base:juno')), ['ask']);
  assert.equal(asked[0].options.length, 2);
  assert.deepEqual(kinds(answer(content, g, 'base:one_notch', choice)), ['say', 'say', 'give']);
  const met = talk(content, g, 'base:marisol');
  assert.deepEqual(kinds(met), ['say', 'fight']);
  assert.deepEqual(kinds(winRival(g, 'base:marisol_dawn').show), ['say', 'done', 'quest']);
  assert.ok(isDone(content, g, 'base:one_notch'));
  assert.equal(goals(content, g)[0].done, true);
  return { g, met: met[0].text.en };
}

test('the story of the valley can be finished, and what you chose is seen and heard', () => {
  const wound = story(0);
  const still = story(1);
  assert.notEqual(wound.met, still.met);
  assert.ok(mood(content, wound.g).mist < mood(content, still.g).mist);
  assert.equal(mood(content, wound.g).ground.crop, '#f2c04a');
  assert.deepEqual(mood(content, still.g).sky, valley.sky);
  assert.notEqual(talk(content, wound.g, 'base:idris')[0].text.en, talk(content, still.g, 'base:idris')[0].text.en);
  assert.ok(wound.g.gifts['base:sun_toffee']);
  assert.ok(!still.g.gifts['base:sun_toffee']);
  assert.equal(valley.sky[0], '#6d7fc4', 'the pack itself doesn’t change');
});

test('the whole story can be played to its end without a hand being held, whatever you choose', () => {
  for (const [choose, seed] of [
    [() => 0, 1],
    [(_, all) => all.length - 1, 2],
    [quest => quest.length % 2, 3],
  ]) {
    const { g, log } = journey(content, { seed, choose, real: false });
    for (const { id } of content.quests.values()) assert.ok(isDone(content, g, id), `${id} is not done`);
    for (const { id } of content.rivals.values()) assert.ok(g.won.includes(id), id);
    assert.deepEqual([...new Set([HOME, ...log.path])].sort(), [...content.areas.keys()].sort());
  }
});

test('the ending: every region has one answer, everybody is home again, and a shared hour needs a friend', () => {
  const REGIONS = {
    dawn: ['wound', 'still'],
    terrace: ['wound', 'still'],
    noon: ['back', 'dusk'],
    kiln: ['wound', 'still'],
    dusk: ['wound', 'still'],
    market: ['wound', 'still'],
  };
  const steps = content.quests.get('base:six_hands').steps;
  const last = steps.findIndex(s => s.set === 'base:home');
  for (const pick of [0, 1, 2]) {
    const { g, log } = journey(content, { real: false, choose: (_, all) => Math.min(pick, all.length - 1) });
    const said = log.seen.filter(s => s.text);
    const has = f => g.flags.includes(`base:${f}`);
    for (const [region, ways_] of Object.entries(REGIONS)) {
      const ends = steps.slice(last).filter(s => s.say && s.if && [s.if].flat().some(f => f.startsWith(`base:${region}_`)));
      assert.equal(ends.length, 3, region);
      assert.equal(ends.filter(s => said.some(one => one.text.en === s.say.en)).length, 1, `${region} ${pick}`);
      assert.equal(ways_.filter(w => has(`${region}_${w}`)).length, region === 'market' && pick === 2 ? 0 : 1, region);
      assert.equal(has(`${region}_shared`), region === 'market' ? pick === 2 : pick === 0, region);
    }
    const at = (area, id) => things(content, { ...g, area: `base:${area}` }).filter(t => t.id === `base:${id}`).length;
    for (const [area, id] of [
      ['dawn_valley', 'wenna'],
      ['terraces', 'odile'],
      ['noon_town', 'perpetua'],
      ['kiln_quarter', 'magda'],
      ['dusk_city', 'bastian'],
      ['dusk_city', 'hale'],
    ]) {
      assert.equal(at(area, id), 1, id);
      assert.equal(at('dial', id), 0, id);
    }
    assert.equal(at('night_market', 'tamsin'), has('market_wound') ? 0 : 1);
    assert.equal(!!mood(content, { ...g, area: 'base:night_market' }).light.night, !has('market_wound'));
  }
  const g = newGame(content);
  assert.deepEqual(things(content, { ...g, area: 'base:dawn_valley' }).filter(t => t.id === 'base:wenna').length, 1);
  g.flags.push('base:dial_open');
  assert.equal(things(content, { ...g, area: 'base:dawn_valley' }).filter(t => t.id === 'base:wenna').length, 0);
});

test('the story asks for no grinding: a plain player gets through it, and loses now and then', () => {
  const runs = [1, 2, 3, 4].map(seed => journey(content, { seed, choose: quest => (seed >> (quest.length % 2)) & 1 }).log);
  const mean = runs.reduce((sum, log) => sum + log.matches, 0) / runs.length;
  const rivals = content.rivals.size;
  assert.ok(mean < rivals * 9, `${mean} matches for ${rivals} rivals`);
  if (process.env.SHOW) console.log(runs.map(({ matches, lost }) => [matches, lost]));
});

test('people come and go, and roads open, as the story says', () => {
  const g = newGame(content);
  const who = () => things(content, g).some(t => t.id === 'base:idris');
  assert.ok(who());
  assert.deepEqual(ways(content, HOME, 'east', g), []);
  g.flags.push('base:dawn_still');
  assert.ok(!who());
  g.quests['base:one_notch'] = { at: 99, goal: null, seen: null };
  assert.deepEqual(ways(content, HOME, 'east', g), ['base:terraces']);
  const c = own([{ if: ['my:a', '!my:b'], set: 'my:c' }]);
  const run = flags => {
    const one = started(c);
    one.flags.push(...flags);
    advance(c, one);
    return one.flags.includes('my:c');
  };
  assert.deepEqual([[], ['my:a'], ['my:a', 'my:b']].map(run), [false, true, false]);
});

test('an area may say nothing of mist or change', () => {
  const c = own([{ rest: true }], {
    areas: [{ id: 'my:a', name: en('A'), sky: ['#112233', '#112233'], level: [1, 2], legend: { C: 'camp' }, map: ['C', 'C', 'C'] }],
  });
  const g = newGame(c);
  arrive(c, g, 'my:a');
  assert.deepEqual(mood(c, g), { sky: ['#112233', '#112233'], mist: 0, light: {}, clock: null, going: false, ground: {} });
});

test('quests: what can start or end a wait', () => {
  const until = (cond, act) => {
    const c = own([{ until: cond }, { say: en('yes') }]);
    const g = started(c);
    const yes = () => advance(c, g).some(s => s.text?.en === 'yes');
    assert.ok(!yes(), JSON.stringify(cond));
    act(g, c);
    assert.ok(yes(), JSON.stringify(cond));
  };
  until({ when: 'recruited', creature: 'base:gnomule' }, g => {
    g.journal['base:gnomule'] = { met: 1, trust: 0, joined: 1 };
  });
  until({ when: 'won', rival: 'base:corin_dawn' }, g => g.won.push('base:corin_dawn'));
  until({ when: 'level', level: 9 }, g => {
    g.team[0].level = 9;
  });
  until({ when: 'flag', flag: 'my:x' }, g => g.flags.push('my:x'));
  until({ when: 'finished', quest: 'base:one_notch' }, (g, c) => {
    g.quests['base:one_notch'] = { at: c.quests.get('base:one_notch').steps.length, goal: null };
  });
});

test('a quest that hasn’t begun isn’t done', () => assert.equal(isDone(content, newGame(content), 'base:one_notch'), false));
test('quests: flags, resting, skipping, and a match already won', () => {
  const c = own([
    { set: 'my:done' },
    { set: 'my:done' },
    { rest: true },
    { if: '!my:done', say: en('no') },
    { fight: 'base:corin_dawn' },
    { say: en('after') },
  ]);
  const g = started(c);
  Object.assign(g, { x: 20, y: 20 });
  g.won.push('base:corin_dawn');
  assert.deepEqual(
    advance(c, g)
      .filter(s => s.do === 'say')
      .at(-1).text.en,
    'after',
  );
  assert.equal(g.flags.filter(f => f === 'my:done').length, 1);
  assert.deepEqual({ x: g.x, y: g.y }, campOf(valley));
});

test('quests: a question from someone is asked again by them only', () => {
  const c = own([
    {
      by: 'base:juno',
      ask: {
        text: en('?'),
        options: [
          { text: en('a'), set: 'my:a' },
          { text: en('b'), set: 'my:b' },
        ],
      },
    },
  ]);
  const g = started(c);
  advance(c, g);
  assert.ok(!kinds(talk(c, g, 'base:corin')).includes('ask'));
  assert.deepEqual(kinds(talk(c, g, 'base:juno')), ['ask']);
  assert.ok(kinds(answer(c, g, 'my:q', 1)).includes('done'));
  assert.ok(g.flags.includes('my:b'));
});

test('someone with no line that fits says their last', () => {
  const c = own([{ rest: true }], {
    people: [
      {
        id: 'my:p',
        name: en('P'),
        look: content.people.get('base:juno').look,
        lines: [
          { if: 'my:x', say: en('x') },
          { if: 'my:y', say: en('n') },
          { if: 'my:y', say: en('y') },
        ],
      },
    ],
  });
  const g = newGame(c);
  advance(c, g);
  assert.equal(talk(c, g, 'my:p')[0].text.en, 'y');
});

// ---- Matches
test('meeting a creature: its level is the area’s, and old trust counts', () => {
  const g = newGame(content);
  const thing = at(g, 'creatures', 'brindew');
  g.journal[thing.id] = { met: 1, trust: 40, joined: 0 };
  const m = meet(content, g, thing, n => n - 1);
  assert.equal(m.foes[0].level, 5);
  assert.equal(m.state.wild.trust, 40);
  assert.equal(g.journal[thing.id].met, 2);
  assert.equal(meet(content, g, thing, zero).foes[0].level, 3);
  assert.equal(m.state.wild.gift, 'base:dew_jelly');
  const coil = meet(content, g, { id: 'base:smokoil', key: 'k' }, zero);
  assert.equal(coil.state.wild.likes[0].type, 'kiln');
  const bare = structuredClone(content.creatures.get('base:brindew'));
  delete bare.gift;
  assert.equal(
    meet({ ...content, creatures: new Map([...content.creatures, ['base:brindew', bare]]) }, g, thing, zero).state.wild.gift,
    null,
  );
});

test('after a match: experience for the team, a little less for those at home, trust kept up to fifty', () => {
  const g = newGame(content);
  const thing = at(g, 'creatures', 'brindew');
  const home = { ...structuredClone(g.team[0]), uid: 9 };
  g.store.push(home);
  const r = settleMatch(content, g, ended({ winner: 0, how: 'dozed' }, 90), [{ level: 5 }], { thing });
  assert.deepEqual([g.team[0].xp, home.xp, r.news.length], [50, 38, 0]);
  assert.equal(g.journal[thing.id].trust, 50);
  assert.equal(at(g, 'creatures', 'brindew'), undefined, 'it rests');
  g.time += REST_TIME;
  assert.ok(at(g, 'creatures', 'brindew'));
  const big = settleMatch(content, g, ended({ winner: 0, how: 'dozed' }), [{ level: 5 }, { level: 5 }], { rival: 'base:corin_dawn' });
  assert.equal(big.news[0].level, 6);
  assert.equal(g.team[0].xp, 100);
  assert.ok(g.won.includes('base:corin_dawn'));
  const gone = settleMatch(content, g, ended({ winner: null, how: 'gone' }, 20), [{ level: 5 }], { thing });
  assert.deepEqual([gone.won, gone.joined, g.journal[thing.id].trust], [false, null, 20]);
});

test('a new friend joins the team, or the store when that is full', () => {
  const g = newGame(content);
  const thing = at(g, 'creatures', 'larkspurt');
  for (let i = 0; i < 4; i++) settleMatch(content, g, ended({ winner: 0, how: 'joined' }), [{ level: 3 }], { thing });
  assert.deepEqual([g.team.length, g.store.length, g.journal[thing.id].joined, g.journal[thing.id].met], [4, 1, 4, 2]);
  assert.equal(new Set([...g.team, ...g.store].map(o => o.uid)).size, 5);
});

test('a match with nothing at stake leaves only experience', () => {
  const g = newGame(content);
  assert.equal(settleMatch(content, g, ended({ winner: 0, how: 'dozed' }), [{ level: 5 }]).won, true);
  assert.deepEqual(g.won, []);
});

// A player who isn't clever: waits to win trust, fights when it is a rival.
test('a plain player can win trust, and beat both rivals, without grinding', () => {
  const run = seed => {
    const pick = dice(seed);
    const g = newGame(content);
    g.gifts = { 'base:seed_cake': 2, 'base:dew_jelly': 2, 'base:honey_crumb': 1 };
    const fight = (m, options, calm) => {
      let s = m.state;
      while (!s.over) {
        let a = decide(view(s, 0, pick), 0, 'normal', pick);
        if (calm && !s.need[0])
          a =
            s.wild.trust >= 100
              ? { do: 'invite' }
              : !s.wild.gifted && g.gifts[s.wild.gift]
                ? { do: 'gift', gift: s.wild.gift }
                : { do: 'rest' };
        s = play(s, a, decide(view(s, 1, pick), 1, 'normal', pick)).state;
      }
      return settleMatch(content, g, s, m.foes, options);
    };
    let matches = 0;
    const wild = (name, calm) => {
      matches++;
      const thing = things(content, { ...g, resting: {} }).find(t => t.id === `base:${name}`);
      return fight(meet(content, g, thing, pick), { thing }, calm);
    };
    while (!wild('tumbelisk', true).joined && matches < 20);
    while (!wild('brindew', true).joined && matches < 20);
    while (!wild('larkspurt', true).joined && matches < 40) wild('gnomule', false);
    for (const id of ['corin_dawn', 'marisol_dawn'])
      while (matches < 60) {
        matches++;
        if (fight(challenge(content, g, `base:${id}`, pick), { rival: `base:${id}` }).won) break;
        wild('hushwick', false);
      }
    return { matches, level: g.team[0].level, won: g.won.length };
  };
  const runs = Array.from({ length: 12 }, (_, i) => run(i + 1));
  for (const r of runs) assert.equal(r.won, 2, JSON.stringify(r));
  const mean = runs.reduce((sum, r) => sum + r.matches, 0) / runs.length;
  assert.ok(mean < 25, `${mean} matches`);
  if (process.env.SHOW) console.log(runs);
});

// ---- The team
test('moving creatures between team and store', () => {
  const g = newGame(content);
  const add = (list, uid) => list.push({ ...g.team[0], uid });
  assert.equal(place(g, 1, null), false, 'never an empty team');
  assert.equal(place(g, 1, 3), false);
  add(g.team, 2);
  add(g.store, 3);
  assert.ok(place(g, 2, 0));
  assert.deepEqual(
    g.team.map(o => o.uid),
    [2, 1],
  );
  assert.equal(place(g, 3, null), false);
  assert.ok(place(g, 3, 0));
  assert.deepEqual([g.team.map(o => o.uid), g.store.map(o => o.uid)], [[3, 1], [2]]);
  assert.ok(place(g, 2, 2));
  assert.equal(g.team.length, 3);
  assert.ok(place(g, 1, null));
  assert.deepEqual(
    g.store.map(o => o.uid),
    [1],
  );
});

test('changing moves: four at most, one at least, only what it knows', () => {
  const one = newGame(content).team[0];
  one.level = 12;
  one.moves = ['base:pot_knock'];
  assert.equal(toggleMove(content, one, 'base:pot_knock'), false);
  assert.equal(toggleMove(content, one, 'base:downpour'), false);
  for (const m of ['glaze_over', 'brick_toss', 'drip_tap']) assert.ok(toggleMove(content, one, `base:${m}`));
  assert.equal(toggleMove(content, one, 'base:hot_crumbs'), false);
  assert.ok(toggleMove(content, one, 'base:pot_knock'));
  assert.ok(toggleMove(content, one, 'base:hot_crumbs'));
  const match = ['base:pot_knock'];
  assert.ok(toggleMove(content, one, 'base:firing_day', match, 20, 'base:brockiln'));
  assert.equal(match.length, 2);
});

// ---- Saving
const through = (g, c = content) => mend(c, JSON.parse(JSON.stringify(g)));
test('a saved game comes back the same', () => {
  const { g } = story(0);
  g.team[0].match = ['base:pot_knock'];
  g.team[0].training = ['hp'];
  g.time = 100;
  g.resting = { a: 120 };
  assert.deepEqual(through(g), g);
  const plain = newGame(content);
  assert.deepEqual(through(plain), plain);
});

test('without its pack a creature sleeps, and wakes with everything it knew', () => {
  const g = newGame(both);
  const thing = { id: 'moonmarsh:bitternight', key: 'k' };
  settleMatch(both, g, ended({ winner: 0, how: 'joined' }), [{ level: 6 }], { thing });
  arrive(both, g, 'moonmarsh:marsh');
  advance(both, g);
  const bird = structuredClone(g.team[1]);
  assert.equal(sleepers(g, 'moonmarsh'), 1);
  const without = through(g);
  assert.deepEqual([without.asleep, without.team.length, without.area], [[bird], 1, HOME]);
  assert.ok(without.quests['moonmarsh:quiet_please']);
  const back = through(without, both);
  assert.deepEqual(
    [...back.team, ...back.store].find(o => o.uid === bird.uid),
    bird,
  );
  assert.equal(back.asleep.length, 0);
  const alone = structuredClone(g);
  alone.team = [bird];
  const helped = through(alone);
  assert.equal(helped.team[0].id, FIRST);
  assert.notEqual(helped.team[0].uid, bird.uid);
  const kept = structuredClone(g);
  kept.team = [bird];
  kept.store = [g.team[0]];
  assert.deepEqual(
    through(kept).team.map(o => o.uid),
    [1],
  );
});

test('a creature under an old name, or without its moves, still wakes', () => {
  const c = loadPacks([
    baseText,
    JSON.stringify({ ...JSON.parse(marsh), aliases: { 'moonmarsh:old_bird': 'moonmarsh:bitternight' } }),
  ]).content;
  const g = newGame(c);
  g.team[0].id = 'moonmarsh:old_bird';
  g.team[0].moves = ['gone:x'];
  const one = through(g, c).team[0];
  assert.equal(one.id, 'moonmarsh:bitternight');
  assert.ok(one.moves.length > 0);
});

test('junk is not a saved game, and damage is repaired', () => {
  for (const junk of [
    null,
    7,
    'x',
    {},
    { v: 2 },
    { v: 1 },
    { v: 1, team: [] },
    { v: 1, team: [null, 7, { id: 3 }, { id: 'a', uid: 0 }, { id: 'a', uid: 1, level: 99 }] },
  ])
    assert.equal(mend(content, junk), null, JSON.stringify(junk));
  const g = newGame(content);
  const worse = {
    ...structuredClone(g),
    team: [{ ...g.team[0], xp: 1e9, training: ['magic', 'hp'], nick: 7, match: 7, moves: 7 }, g.team[0]],
    store: Array.from({ length: 2 }, (_, i) => ({ ...g.team[0], uid: 5 + i })),
    gifts: { a: -1, b: 2 },
    journal: { a: null, b: { met: 'x' }, c: { met: 1, trust: 90, joined: 0 } },
    quests: { a: null, b: { at: 3 }, 'base:one_notch': { at: 999 } },
    flags: ['ok', 7],
    taken: 'x',
    time: -4,
    resting: { a: 1e9, b: 'x', c: 3 },
    x: 0,
    y: 0,
  };
  const m = mend(content, worse);
  assert.deepEqual([m.team.length, m.team[0].xp, m.team[0].training, m.team[0].nick, m.team[0].match], [1, 0, ['hp'], '', null]);
  assert.ok(m.team[0].moves.length);
  assert.deepEqual([m.gifts, m.flags, m.taken, m.time, m.resting, m.uid], [{ b: 2 }, ['ok'], [], 0, { c: 3 }, 6]);
  assert.equal(m.journal.c.trust, 50);
  assert.equal(m.journal.b, undefined);
  assert.deepEqual(Object.keys(m.quests), ['b']);
  assert.deepEqual({ x: m.x, y: m.y }, campOf(valley));
  assert.deepEqual(mend(content, { ...g, gifts: [1], journal: null, quests: 7 }).gifts, {});
  assert.deepEqual({ ...mend(content, { ...g, x: 'a' }) }.x, campOf(valley).x);
  assert.equal(mend(content, { ...g, quests: { 'base:one_notch': { at: 5, goal: 0, seen: 5 } } }).quests['base:one_notch'].goal, null);
  const many = mend(content, { ...g, team: Array.from({ length: 6 }, (_, i) => ({ ...g.team[0], uid: i + 1 })) });
  assert.deepEqual([many.team.length, many.store.length], [4, 2]);
});

// ---- To the letter, on a small map
const YARD = {
  id: 'my:yard',
  name: en('Yard'),
  sky: ['#112233', '#445566'],
  level: [2, 4],
  ground: { grass: '#00ff00', path: '#111111' },
  legend: { '.': 'grass', '#': 'trees', C: 'camp', s: 'sign', k: 'clock', j: 'base:juno', b: 'base:brindew', g: 'base:honey_crumb' },
  map: ['..#..', '.C.sk', '.#...', 'jbg..'],
  signs: [en('S')],
  link: { from: HOME, side: 'north' },
  changes: [
    { if: 'my:x', mist: 0.5, ground: { grass: '#ffffff' } },
    { if: '!my:y', sky: ['#000000', '#000000'] },
  ],
};

const EAST = { ...YARD, id: 'my:east', link: { from: HOME, side: 'east' } };
const yards = (steps = [{ rest: true }], more = {}) => own(steps, { areas: [YARD, EAST], ...more });
const inYard = (c, x, y) => Object.assign(newGame(c), { area: 'my:yard', x, y });
test('a new game, field by field', () => {
  const g = newGame(content);
  const camp = campOf(valley);
  assert.deepEqual(
    { ...g, team: g.team.map(o => [o.uid, o.id, o.level]) },
    {
      v: 1,
      area: HOME,
      x: camp.x,
      y: camp.y + 1,
      team: [[1, FIRST, 5]],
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
    },
  );
});

test('walking: a little room on every side, and the edge of the map', () => {
  const c = yards();
  const go = (x, y, dx, dy) => {
    const g = inYard(c, x, y);
    const out = walk(c, g, dx, dy);
    return [Number(g.x.toFixed(2)), Number(g.y.toFixed(2)), out];
  };
  assert.deepEqual(go(1, 0, 0.2, 0), [1.2, 0, null]);
  assert.deepEqual(go(1, 0, 0.3, 0), [1, 0, null], 'trees to the right');
  assert.deepEqual(go(3, 0, -0.3, 0), [3, 0, null], 'trees to the left');
  assert.deepEqual(go(3, 0, -0.2, 0), [2.8, 0, null]);
  assert.deepEqual(go(1, 1, 0, 0.3), [1, 1, null], 'trees below');
  assert.deepEqual(go(1, 1, 0, 0.2), [1, 1.2, null]);
  assert.deepEqual(go(1, 3, 0, -0.3), [1, 3, null], 'trees above');
  assert.deepEqual(go(2, 1, 0, -0.3), [2, 1, null], 'trees above');
  assert.deepEqual(go(2, 1, 0, -0.2), [2, 0.8, null]);
  assert.deepEqual(go(0, 0, -0.1, 0), [0, 0, 'west']);
  assert.deepEqual(go(0, 0, 0, -0.1), [0, 0, 'north']);
  assert.deepEqual(go(4, 3, 0.1, 0), [4, 3, 'east']);
  assert.deepEqual(go(4, 3, 0, 0.1), [4, 3, 'south']);
  assert.deepEqual(go(0, 0, 0, 0), [0, 0, null]);
  assert.deepEqual(go(4, 3, 0, 0), [4, 3, null]);
  assert.deepEqual(go(0, 1, 0, 0.1), [0, 1.1, null], 'along an edge is not off it');
  assert.deepEqual(go(3, 3, 0.1, 0), [3.1, 3, null]);
  assert.deepEqual(go(0.05, 0, -0.04, 0)[2], null);
});

test('the way there, step by step', () => {
  const area = yards().areas.get('my:yard');
  const way = (x, y, a, b) => route(area, { x, y }, { x: a, y: b })?.map(p => [p.x, p.y]);
  assert.deepEqual(way(1, 1, 3, 2), [
    [2, 1],
    [2, 2],
    [3, 2],
  ]);
  assert.deepEqual(way(3.2, 1.6, 4, 3), [
    [3, 3],
    [4, 3],
  ]);
  assert.deepEqual(way(1, 1, 2, 0), [[1, 0]], 'beside the trees');
  assert.deepEqual(way(0, 0, 0, 0), []);
  const cut = { ...area, map: ['.#.'] };
  assert.equal(route(cut, { x: 0, y: 0 }, { x: 2, y: 0 }), null);
});

test('what is about, and when it is not', () => {
  const c = yards();
  const g = inYard(c, 1, 1);
  const all = things(c, g);
  assert.deepEqual(
    all.map(t => [t.kind, t.id, t.x, t.y, t.key]),
    [
      ['camp', 'camp', 1, 1, 'my:yard 1,1'],
      ['sign', 'sign', 3, 1, 'my:yard 3,1'],
      ['clock', 'clock', 4, 1, 'my:yard 4,1'],
      ['people', 'base:juno', 0, 3, 'my:yard 0,3'],
      ['creatures', 'base:brindew', 1, 3, 'my:yard 1,3'],
      ['gifts', 'base:honey_crumb', 2, 3, 'my:yard 2,3'],
    ],
  );
  g.taken.push('my:yard 2,3');
  g.resting['my:yard 1,3'] = 5;
  assert.equal(things(c, g).length, 4);
  g.time = 5;
  assert.equal(things(c, g).length, 5);
  assert.equal(inReach(c, Object.assign(g, { x: 3, y: 2.5 })).kind, 'sign', 'just within reach');
  assert.equal(inReach(c, Object.assign(g, { x: 3, y: 2.51 })), null);
  assert.equal(nearby(c, g)[0].far, 1.5099999999999998);
});

test('ways out, and where you come in', () => {
  const c = yards();
  assert.deepEqual(
    ['north', 'east', 'south', 'west'].map(side => ways(c, HOME, side, newGame(c))),
    [['my:yard'], ['my:east'], [], []],
  );
  assert.deepEqual(
    ['north', 'east', 'south', 'west'].map(side => ways(c, 'my:east', side, newGame(c))),
    [[], [], [], [HOME]],
  );
  const by = side => {
    const g = newGame(c);
    arrive(c, g, 'my:yard', side);
    return [g.area, g.x, g.y];
  };
  assert.deepEqual([null, 'north', 'south', 'east', 'west'].map(by), [
    ['my:yard', 1, 1],
    ['my:yard', 2, 3],
    ['my:yard', 3, 0],
    ['my:yard', 0, 2],
    ['my:yard', 4, 2],
  ]);
});

test('how an area looks, before and after', () => {
  const c = yards();
  const g = inYard(c, 1, 1);
  assert.deepEqual(mood(c, g), {
    sky: ['#000000', '#000000'],
    mist: 0,
    light: {},
    clock: null,
    going: false,
    ground: { grass: '#00ff00', path: '#111111' },
  });
  g.flags.push('my:x', 'my:y');
  assert.deepEqual(mood(c, g), {
    sky: ['#112233', '#445566'],
    mist: 0.5,
    light: {},
    clock: null,
    going: false,
    ground: { grass: '#ffffff', path: '#111111' },
  });
});

test('a quest told step by step', () => {
  const steps = [
    { until: { when: 'enter_area', area: 'my:yard' } },
    { goal: en('g1') },
    { say: en('one') },
    { say: en('two'), by: 'base:juno' },
    { give: { gift: 'base:honey_crumb', count: 3 } },
    { until: { when: 'talked', person: 'base:juno' } },
    {
      ask: {
        text: en('?'),
        options: [
          { text: en('a'), set: 'my:a' },
          { text: en('b'), set: 'my:b' },
        ],
      },
    },
    { goal: en('g2') },
    { fight: 'base:corin_dawn' },
    { say: en('end') },
  ];
  const c = yards(steps);
  const g = newGame(c);
  const mine_ = show => show.filter(s => s.quest === 'my:q' || (s.quest === undefined && !['base:x'].includes(s.by)));
  advance(c, g);
  assert.equal(g.quests['my:q'], undefined);
  assert.ok(goals(c, g).every(one => one.quest !== 'my:q'));
  g.flags.push('my:go');
  assert.deepEqual(advance(c, g), [{ do: 'quest', quest: 'my:q' }]);
  assert.deepEqual(g.quests['my:q'], { at: 0, goal: null, seen: null });
  assert.ok(goals(c, g).every(one => one.quest !== 'my:q'));
  g.area = 'my:yard';
  assert.deepEqual(advance(c, g), [
    { do: 'say', by: null, text: en('one') },
    { do: 'say', by: 'base:juno', text: en('two') },
    { do: 'give', gift: 'base:honey_crumb', count: 3 },
  ]);
  assert.deepEqual(
    goals(c, g).find(one => one.quest === 'my:q'),
    { quest: 'my:q', name: en('Q'), text: en('g1'), done: false },
  );
  assert.equal(g.gifts['base:honey_crumb'], 3);
  assert.deepEqual(mine_(talk(c, g, 'base:juno')), [{ do: 'ask', quest: 'my:q', by: null, text: en('?'), options: [en('a'), en('b')] }]);
  assert.equal(g.quests['my:q'].seen, 6);
  assert.deepEqual(answer(c, g, 'my:q', 0), [{ do: 'fight', rival: 'base:corin_dawn' }]);
  assert.deepEqual([g.flags.includes('my:a'), g.flags.includes('my:b'), g.quests['my:q'].at], [true, false, 8]);
  assert.deepEqual(advance(c, g), []);
  g.won.push('base:corin_dawn');
  assert.deepEqual(advance(c, g), [
    { do: 'say', by: null, text: en('end') },
    { do: 'done', quest: 'my:q' },
  ]);
  assert.deepEqual(advance(c, g), []);
  assert.equal(goals(c, g).find(one => one.quest === 'my:q').done, true);
});

test('waits: by the best of the team, and by how many have joined', () => {
  const c = yards([{ until: { when: 'level', level: 9 } }, { until: { when: 'recruited_any', count: 3 } }, { say: en('yes') }]);
  const g = started(c);
  const yes = () => advance(c, g).some(s => s.text?.en === 'yes');
  g.team.push({ ...g.team[0], uid: 2, level: 8 });
  assert.ok(!yes());
  assert.equal(g.quests['my:q'].at, 0);
  g.team[1].level = 9;
  assert.ok(!yes());
  assert.equal(g.quests['my:q'].at, 1);
  g.journal.a = { joined: 1 };
  g.journal.b = { joined: 1 };
  assert.ok(!yes());
  g.journal.b.joined = 2;
  assert.ok(yes());
});

test('who takes the field, and what a match begins with', () => {
  const g = newGame(content);
  const rival = content.rivals.get('base:marisol_dawn');
  for (const uid of [2, 3, 4]) g.team.push({ ...structuredClone(g.team[0]), uid });
  const asked = [];
  const c = challenge(content, g, rival.id, n => {
    asked.push(n);
    return 77;
  });
  assert.deepEqual(asked, [2 ** 32]);
  assert.equal(c.state.seed, 77);
  assert.equal(c.state.sides[0].team.length, 3);
  assert.deepEqual(
    c.foes,
    rival.team.map(({ creature, level }) => ({ id: creature, level, training: [], moves: latest(content, creature, level) })),
  );
  assert.deepEqual(
    c.state.sides[1].team.map(f => [f.creature, f.level]),
    rival.team.map(o => [o.creature, o.level]),
  );
  assert.equal(c.state.wild, null);
  for (const { creature } of rival.team)
    assert.deepEqual(g.journal[creature], creature === FIRST ? { met: 2, trust: 0, joined: 0 } : { met: 0, trust: 0, joined: 0 });
  const m = meet(content, g, { id: 'base:gnomule', key: 'k' }, zero);
  const kind = content.creatures.get('base:gnomule');
  assert.deepEqual(m.foes, [{ id: 'base:gnomule', level: 3, training: [], moves: latest(content, 'base:gnomule', 3) }]);
  assert.equal(m.state.sides[0].team.length, 3);
  assert.deepEqual(
    m.state.wild.likes,
    kind.likes.map(l => (l.type ? { ...l, type: l.type.slice(5) } : l)),
  );
  assert.deepEqual([m.state.wild.gift, m.state.wild.trust, g.journal['base:gnomule']], [kind.gift, 0, { met: 1, trust: 0, joined: 0 }]);
});

test('after a match, field by field', () => {
  const g = newGame(content);
  const thing = at(g, 'creatures', 'brindew');
  const end = (...args) => settleMatch(content, g, ...args);
  Object.assign(g, { x: 3, y: 4, time: 7 });
  g.store.push({ ...structuredClone(g.team[0]), uid: 9 });
  assert.deepEqual(end(ended({ winner: null, how: 'left' }, 30), [{ level: 5 }], { thing, rival: null }), {
    won: false,
    joined: null,
    news: [],
    show: [{ do: 'quest', quest: 'base:one_notch' }, ...advance(content, newGame(content)).slice(1)],
  });
  assert.deepEqual(
    [g.team[0].xp, g.store[0].xp, g.x, g.y, g.resting, g.journal[thing.id]],
    [0, 0, 3, 4, { [thing.key]: 52 }, { met: 0, trust: 30, joined: 0 }],
  );
  const won = end(ended({ winner: 0, how: 'dozed' }), [{ level: 5 }, { level: 7 }], { rival: 'base:corin_dawn' });
  assert.deepEqual([won.won, won.joined, won.show], [true, null, []]);
  assert.deepEqual([g.team[0].level, g.team[0].xp, g.store[0].level, g.store[0].xp], [6, 153, 6, 64]);
  assert.deepEqual(
    won.news.map(n => [n.uid, n.id, n.level, n.levels, n.grew]),
    [
      [1, FIRST, 6, 1, null],
      [9, FIRST, 6, 1, null],
    ],
  );
  assert.deepEqual([g.x, g.y, g.won], [3, 4, ['base:corin_dawn']]);
  end(ended({ winner: 1, how: 'dozed' }), [{ level: 5 }], { rival: 'base:marisol_dawn' });
  assert.deepEqual([{ x: g.x, y: g.y }, g.won, g.team[0].xp], [campOf(valley), ['base:corin_dawn'], 153]);
  g.journal[thing.id].met = 5;
  const joins = end(ended({ winner: 0, how: 'joined' }, 100), [{ level: 3 }], { thing });
  assert.deepEqual(joins.joined, g.team[1]);
  assert.deepEqual(
    [g.team[1].uid, g.team[1].id, g.team[1].level, g.uid, g.journal[thing.id]],
    [2, thing.id, 3, 2, { met: 5, trust: 0, joined: 1 }],
  );
});

test('places in the team, one by one', () => {
  const g = newGame(content);
  const add = (list, uid) => list.push({ ...g.team[0], uid });
  const ids = () => [g.team.map(o => o.uid), g.store.map(o => o.uid)];
  add(g.team, 2);
  add(g.team, 3);
  add(g.store, 4);
  add(g.store, 5);
  assert.equal(place(g, 3, 0), true);
  assert.deepEqual(ids(), [
    [3, 2, 1],
    [4, 5],
  ]);
  assert.equal(place(g, 5, 1), true);
  assert.deepEqual(ids(), [
    [3, 5, 1],
    [4, 2],
  ]);
  assert.equal(place(g, 5, null), true);
  assert.deepEqual(ids(), [
    [3, 1],
    [4, 2, 5],
  ]);
  assert.equal(place(g, 2, 3), true);
  assert.deepEqual(ids(), [
    [3, 1, 2],
    [4, 5],
  ]);
  assert.equal(place(g, 4, null), false);
  assert.equal(place(g, 1, 3), false);
  assert.deepEqual(ids(), [
    [3, 1, 2],
    [4, 5],
  ]);
});

test('moves up and down, one by one', () => {
  const one = { ...newGame(content).team[0], level: 12, moves: ['base:pot_knock', 'base:drip_tap'] };
  assert.equal(toggleMove(content, one, 'base:pot_knock'), true);
  assert.deepEqual(one.moves, ['base:drip_tap']);
  assert.equal(toggleMove(content, one, 'base:brick_toss'), true);
  assert.deepEqual(one.moves, ['base:drip_tap', 'base:brick_toss']);
  assert.equal(toggleMove(content, one, 'base:firing_day'), false);
  assert.equal(toggleMove(content, { ...one, level: 15 }, 'base:firing_day'), true);
});

test('what is kept of a saved game, value by value', () => {
  const g = newGame(content);
  const first = g.team[0];
  const back = more => mend(content, { ...structuredClone(g), ...more });
  const kin = more => back({ team: [{ ...first, ...more }] })?.team[0];
  const full = 40 * first.level;
  assert.equal(kin({ xp: full }).xp, full);
  assert.equal(kin({ xp: full + 1 }).xp, 0);
  assert.equal(kin({ xp: -1 }).xp, 0);
  assert.equal(kin({ xp: 1.5 }).xp, 0);
  assert.equal(kin({ nick: '<Pip>' }).nick, 'Pip');
  assert.deepEqual(kin({ training: ['hp', 'might', 'guard', 'speed'] }).training, ['hp', 'might', 'guard']);
  assert.deepEqual(kin({ training: ['speed', 'x'] }).training, ['speed']);
  for (const bad of [{ level: 0 }, { level: 31 }, { level: '5' }, { uid: 0 }, { uid: 1e9 + 1 }, { id: 7 }])
    assert.equal(kin(bad), undefined, JSON.stringify(bad));
  assert.equal(kin({ level: 30 }).level, 30);
  assert.equal(kin({ level: 1, moves: [] }).level, 1);
  assert.equal(kin({ uid: 1e9 }).uid, 1e9);
  const known = ['pot_knock', 'glaze_over', 'drip_tap', 'brick_toss', 'hot_crumbs'].map(n => `base:${n}`);
  assert.deepEqual(kin({ level: 20, moves: known }).moves, known.slice(0, 4));
  assert.deepEqual(kin({ level: 20, moves: ['base:downpour', known[0]] }).moves, [known[0]]);
  assert.deepEqual(kin({ level: 20, moves: ['x'] }).moves, latest(content, FIRST, 20));
  assert.deepEqual(kin({ match: known }).match, known.slice(0, 4));
  assert.deepEqual(kin({ match: [known[0], 7, 'x'.repeat(80), 'y'.repeat(79)] }).match, [known[0], 'y'.repeat(79)]);
  const herd = back({
    team: [first, { ...first, uid: 4 }],
    store: [
      { ...first, uid: 4 },
      { ...first, uid: 3 },
    ],
    asleep: [{ ...first, uid: 8, id: 'gone:x' }],
  });
  assert.deepEqual([herd.team.map(o => o.uid), herd.store.map(o => o.uid), herd.asleep.map(o => o.uid), herd.uid], [[1, 4], [3], [8], 8]);
  const woke = back({ asleep: [{ ...first, uid: 8 }] });
  assert.deepEqual([woke.team.map(o => o.uid), woke.store.map(o => o.uid)], [[1], [8]]);
  assert.deepEqual(back({ flags: [[], null, 'a'] }).flags, ['a']);
  const lone = back({ team: [], store: [], asleep: [{ ...first, uid: 8, id: 'gone:x' }] });
  assert.deepEqual([lone.team.map(o => [o.uid, o.id, o.level]), lone.uid], [[[9, FIRST, 5]], 9]);
});

test('what is kept of where you were and what you did, value by value', () => {
  const g = newGame(content);
  const back = more => mend(content, { ...structuredClone(g), ...more });
  const steps = content.quests.get('base:one_notch').steps;
  const goal = steps.findIndex(s => s.goal);
  const other = steps.findIndex(s => !s.goal);
  const quest = q => back({ quests: { 'base:one_notch': q } }).quests['base:one_notch'];
  assert.deepEqual(back({ gifts: { a: 0, b: 1, c: 999, d: 1000, e: 1.5 } }).gifts, { b: 1, c: 999 });
  assert.deepEqual(
    back({
      journal: {
        a: { met: 1, trust: 50, joined: 0 },
        b: { met: 0, trust: 51, joined: 1e6 },
        c: { met: -1, trust: 0, joined: 0 },
        d: { met: 1, trust: 0 },
        e: { met: 1, joined: 0, trust: 1e6 + 1 },
      },
    }).journal,
    { ...g.journal, a: { met: 1, trust: 50, joined: 0 }, b: { met: 0, trust: 50, joined: 1e6 } },
  );
  assert.deepEqual(quest({ at: steps.length, goal, seen: 0 }), { at: steps.length, goal, seen: 0 });
  assert.equal(quest({ at: steps.length + 1 }), undefined);
  assert.equal(quest({ at: -1 }), undefined);
  assert.deepEqual(quest({ at: 0, goal: other, seen: steps.length + 1 }), { at: 0, goal: null, seen: null });
  assert.deepEqual(quest({ at: 0, goal: steps.length, seen: 'x' }), { at: 0, goal: null, seen: null });
  assert.deepEqual(
    back({
      quests: { 'gone:q': { at: 1000, goal: 1000, seen: 1000 }, 'gone:r': { at: 1001 }, 'gone:s': { at: 3, goal: 1001, seen: 1001 } },
    }).quests,
    { 'gone:q': { at: 1000, goal: 1000, seen: 1000 }, 'gone:s': { at: 3, goal: null, seen: null } },
  );
  const lists = back({ flags: ['a'], taken: ['b', 7], won: ['c'], time: 10, resting: { x: 54.9, y: 55, z: NaN } });
  assert.deepEqual([lists.flags, lists.taken, lists.won, lists.time, lists.resting], [['a'], ['b'], ['c'], 10, { x: 54.9 }]);
  assert.deepEqual(
    [back({ time: Infinity }).time, back({ time: '5' }).time, back({ time: 0.5 }).time, back({ resting: [1, 2] }).resting],
    [0, 0, 0.5, {}],
  );
  const spot = more => {
    const m = back(more);
    return [m.area, m.x, m.y];
  };
  const camp = campOf(valley);
  assert.deepEqual(spot({ x: g.x + 0.2, y: g.y }), [HOME, g.x + 0.2, g.y]);
  for (const wrong of [{ x: `${g.x}` }, { y: `${g.y}` }, { x: 0, y: 0 }, { x: 'a' }, { y: null }, { x: NaN }, { x: 999 }])
    assert.deepEqual(spot(wrong), [HOME, camp.x, camp.y], JSON.stringify(wrong));
  assert.deepEqual(spot({ area: 'gone:x', x: 3, y: 4 }), [HOME, camp.x, camp.y + 1]);
  assert.equal(back({ v: 2 }), null);
  assert.equal(sleepers({ team: [{ id: 'my:a' }, { id: 'mya:b' }], store: [{ id: 'my:c' }] }, 'my'), 2);
});

test('you stand beside somebody to talk, at the nearest open spot', () => {
  const room = (...map) => ({ map, legend: { '.': 'grass', '#': 'trees' } });
  const open = room('.......', '.......', '.......', '.......', '.......');
  const who = { x: 3, y: 2 };
  const alone = (area, from, at) => beside(area, from, at, []);
  assert.deepEqual(alone(open, { x: 3.4, y: 3 }, who), { x: 4, y: 2 });
  assert.deepEqual(alone(open, { x: 2.6, y: 3 }, who), { x: 2, y: 2 });
  assert.deepEqual(alone(open, { x: 3, y: 1 }, who), { x: 2, y: 2 }, 'the left one when both are as near');
  // Already beside: nobody moves, not even onto a whole tile.
  assert.deepEqual(alone(open, { x: 3.95, y: 3.2, more: 1 }, who), { x: 3.95, y: 3.2 });
  assert.deepEqual(alone(open, { x: 2.05, y: 1.7 }, who), { x: 2.05, y: 1.7 });
  assert.deepEqual(alone(open, { x: 2.2, y: 1.7 }, who), { x: 2, y: 2 });
  assert.deepEqual(alone(open, { x: 0.9, y: 2.3 }, { x: 0, y: 2 }), { x: 0.9, y: 2.3 }, 'just far enough');
  // Spots that are shut: the other side, then the corners.
  const east = room('.......', '.......', '..#....', '.......', '.......');
  assert.deepEqual(alone(east, { x: 2.8, y: 3 }, who), { x: 4, y: 2 });
  const corners = room('.......', '.......', '.##.##.', '.......', '.......');
  assert.deepEqual(alone(corners, { x: 3, y: 3 }, who), { x: 2, y: 3 });
  assert.deepEqual(alone(corners, { x: 3.2, y: 1 }, who), { x: 4, y: 1 });
  assert.deepEqual(alone(corners, { x: 3.2, y: 2 }, who), { x: 4, y: 3 }, 'the lower corner when both are as near');
  const none = room('.......', '..#.#..', '..#.#..', '..#.#..', '.......');
  assert.deepEqual(alone(none, { x: 3.2, y: 3 }, who), { x: 3.2, y: 3 });
  // Nobody steps onto somebody else.
  assert.deepEqual(beside(open, { x: 3.4, y: 3 }, who, [{ x: 4, y: 2 }]), { x: 4, y: 3 });
  assert.deepEqual(
    beside(open, { x: 3.4, y: 3 }, who, [
      { x: 4, y: 0 },
      { x: 0, y: 2 },
    ]),
    { x: 4, y: 2 },
  );
  // A spot behind a wall is not worth the walk round it: four steps at most.
  const at = { x: 2, y: 2 };
  const from = { x: 2, y: 3 };
  assert.deepEqual(alone(room('.....', '#####', '#.#.#', '##.##', '#####'), from, at), { x: 2, y: 3 }, 'shut in: no way at all');
  assert.deepEqual(alone(room('.....', '##..#', '##.##', '##.##', '.###.'), from, at), { x: 3, y: 1 }, 'three steps');
  assert.deepEqual(alone(room('.....', '##..#', '##..#', '##.##', '.###.'), from, at), { x: 3, y: 2 }, 'two steps');
  const long = { x: 2, y: 4 };
  assert.deepEqual(alone(room('.....', '##..#', '##.##', '##.##', '##.##', '.###.'), long, at), { x: 3, y: 1 }, 'four steps');
  assert.deepEqual(
    alone(room('.....', '##..#', '##.##', '##.##', '##.##', '##.##'), { x: 2, y: 5 }, at),
    { x: 2, y: 5 },
    'five are too many',
  );
});

test('a quest that ends a chapter knows which, and whether it is the last of its pack', () => {
  assert.deepEqual(chapterOf(content, 'base:one_notch'), { n: 1, last: false });
  assert.deepEqual(chapterOf(content, 'base:market'), { n: 6, last: false });
  assert.deepEqual(chapterOf(content, 'base:six_hands'), { n: 7, last: true });
  const side = [...content.quests.keys()].find(id => ![...content.phases.values()].some(p => p.quests.includes(id)));
  assert.equal(chapterOf(content, side), null);
  const more = own([{ set: 'my:a' }], {
    phases: [{ id: 'my:one', name: en('One'), areas: [HOME], quests: ['my:q'], after: 'base:end' }],
  });
  assert.deepEqual(chapterOf(more, 'my:q'), { n: 1, last: true });
  assert.deepEqual(chapterOf(more, 'base:six_hands'), { n: 7, last: true });
});

test('the last page tells what became of each hour', () => {
  const told = flags => fates({ flags: flags.map(f => `base:${f}`) }).map(one => one.fate);
  assert.deepEqual(
    fates({ flags: [] }).map(one => one.area),
    ['dawn_valley', 'terraces', 'noon_town', 'kiln_quarter', 'dusk_city', 'night_market'].map(id => `base:${id}`),
  );
  for (const one of fates({ flags: [] })) assert.ok(content.areas.has(one.area));
  assert.deepEqual(told([]), Array(6).fill('stays'));
  assert.deepEqual(told(['dawn_wound', 'terrace_wound', 'noon_dusk', 'kiln_wound', 'dusk_wound', 'market_wound']), Array(6).fill('moves'));
  const shared = ['dawn', 'terrace', 'noon', 'kiln', 'dusk', 'market'].map(id => `${id}_shared`);
  assert.deepEqual(told(shared), Array(6).fill('shared'));
  assert.deepEqual(told(['dawn_wound', 'dawn_shared', 'noon_back', 'kiln_still']), ['shared', 'stays', 'stays', 'stays', 'stays', 'stays']);
});
