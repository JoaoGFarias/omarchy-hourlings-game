// A plain player who follows the story to its end, for the tests: walks where the next step is, talks, wins trust,
// takes on whoever is asked for, and trains on wild creatures only after losing.
import { play } from '../src/battle.js';
import { decide, view } from '../src/minds.js';
import { advance, answer, arrive, challenge, isDone, meet, newGame, route, settleMatch, talk, things, ways } from '../src/tale.js';
import { dice } from './balance.js';

const SIDES = ['north', 'east', 'south', 'west'];
// choose(quest, options) answers a question with a number. real: false wins every match without playing it.
export function journey(content, { seed = 1, choose = () => 0, real = true, g = newGame(content), until = null } = {}) {
  const been = new Set([g.area]);
  const pick = dice(seed);
  const log = { matches: 0, lost: {}, trained: 0, seen: [], levels: {}, path: [] };
  const awake = g_ => ({ ...g_, resting: {} });
  const fight = (made, options, calm) => {
    log.matches++;
    let s = made.state;
    if (!real)
      return settleMatch(content, g, { over: { winner: 0, how: calm ? 'joined' : 'dozed' }, wild: { trust: 0 } }, made.foes, options);
    while (!s.over) {
      let a = decide(view(s, 0, pick), 0, 'normal', pick);
      if (calm && !s.need[0]) {
        const liked = s.wild.gift && g.gifts[s.wild.gift] > 0 && !s.wild.gifted;
        if (liked) g.gifts[s.wild.gift]--;
        a = s.wild.trust >= 100 ? { do: 'invite' } : liked ? { do: 'gift', gift: s.wild.gift } : { do: 'rest' };
      }
      s = play(s, a, decide(view(s, 1, pick), 1, 'normal', pick)).state;
    }
    return settleMatch(content, g, s, made.foes, options);
  };
  // The area where someone or something is, and the way there.
  const inArea = (id, name) => things(content, awake({ ...g, area: id })).find(t => t.id === name);
  const travel = found => {
    const line = [{ id: g.area, back: null }];
    const met = new Set([g.area]);
    for (const at of line) {
      if (found(at.id)) {
        const way = [];
        for (let one = at; one.back; one = one.back) way.unshift(one);
        for (const { id, side } of way) {
          arrive(content, g, id, side);
          been.add(id);
          log.path.push(id);
          see(advance(content, g));
        }
        return true;
      }
      for (const side of SIDES)
        for (const id of ways(content, at.id, side, g))
          if (!met.has(id)) {
            met.add(id);
            line.push({ id, side, back: at });
          }
    }
    return false;
  };
  const see = show => {
    log.seen.push(...show);
    for (const one of show)
      if (one.do === 'ask') see(answer(content, g, one.quest, choose(one.quest, one.options)));
      else if (one.do === 'fight') wanted = one.rival;
      else if (one.do === 'done') log.levels[one.quest] = [log.matches, g.team[0].level];
  };
  // A team of fewer than three asks somebody new along; a full one practises.
  const train = () => {
    log.trained++;
    const all = things(content, awake(g)).filter(t => t.kind === 'creatures');
    const fresh = all.filter(t => ![...g.team, ...g.store].some(one => one.id === t.id));
    const calm = g.team.length < 4 && fresh.length > 0;
    const from = calm ? fresh : all;
    const thing = from[pick(from.length)];
    see(fight(meet(content, g, thing, pick), { thing }, calm).show);
  };
  let wanted = null;
  see(advance(content, g));
  for (let turn = 0; turn < 900; turn++) {
    if (wanted) {
      const id = wanted;
      wanted = null;
      const r = fight(challenge(content, g, id, pick), { rival: id });
      see(r.show);
      if (!r.won) {
        log.lost[id] = (log.lost[id] ?? 0) + 1;
        train();
        train();
      }
      continue;
    }
    const quest = [...content.quests.values()].find(q => g.quests[q.id] && !isDone(content, g, q.id));
    if (quest?.id === until) break;
    // Nothing to do: on to where you haven't been.
    if (!quest) {
      if (!travel(id => id !== g.area && !been.has(id))) break;
      continue;
    }
    const step = quest.steps[g.quests[quest.id].at];
    const who = step.until?.person ?? (step.fight && content.rivals.get(step.fight).person) ?? step.until?.creature;
    if (step.until?.when === 'enter_area') {
      if (!travel(id => id === step.until.area)) throw Error(`no way to ${step.until.area}`);
      continue;
    }
    if (
      step.until?.when === 'recruited_any'
        ? !travel(id => things(content, awake({ ...g, area: id })).some(t => t.kind === 'creatures'))
        : !travel(id => inArea(id, who))
    )
      throw Error(`${quest.id}: nobody finds ${who}`);
    const thing = who ? inArea(g.area, who) : things(content, awake(g)).find(t => t.kind === 'creatures');
    if (!thing) throw Error(`${quest.id}: ${who} has gone`);
    if (!route(content.areas.get(g.area), g, thing)) throw Error(`${quest.id}: ${who} can’t be reached`);
    if (thing.kind === 'people') see(talk(content, g, thing.id));
    else see(fight(meet(content, g, thing, pick), { thing }, true).show);
  }
  return { g, log };
}
