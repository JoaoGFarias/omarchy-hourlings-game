import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATCH_LEVEL,
  cleanNick,
  decodeTeam,
  encodeTeam,
  fighterOf,
  forMatch,
  gain,
  grown,
  latest,
  learnable,
  needed,
  newOwned,
  wildXp,
} from '../src/team.js';
import { crc32, loadPacks } from '../src/packs.js';
import { base, baseText, marshText } from '../testlib/base.js';

const { content, packs } = base();
const marsh = marshText;
const own = (name, level = 5) => newOwned(content, 1, `base:${name}`, level);
const team = () => ['kilnip', 'brindew', 'hushwick'].map(n => own(n));

test('moves come with levels, and a grown form keeps what its younger form could learn', () => {
  assert.deepEqual(learnable(content, 'base:brindew', 1), ['base:drip_tap', 'base:morning_sip']);
  assert.ok(learnable(content, 'base:fontlever', 20).includes('base:hot_crumbs'));
  assert.ok(!learnable(content, 'base:brindew', 20).includes('base:deep_root'));
  assert.equal(new Set(learnable(content, 'base:fontlever', 30)).size, learnable(content, 'base:fontlever', 30).length);
  assert.equal(latest(content, 'base:brindew', 20).length, 4);
});

test('growing happens at its level', () => {
  assert.equal(grown(content, 'base:brindew', 11), 'base:brindew');
  assert.equal(grown(content, 'base:brindew', 12), 'base:fontlever');
  assert.equal(grown(content, 'base:fontlever', 30), 'base:fontlever');
});

test('two creatures that grow into each other don’t go round for ever', () => {
  const two = {
    ...content,
    creatures: new Map([
      ['a:a', { grows: { to: 'a:b', level: 2 }, moves: [[1, 'x']] }],
      ['a:b', { grows: { to: 'a:a', level: 2 }, moves: [[1, 'y']] }],
    ]),
  };
  assert.equal(grown(two, 'a:a', 5), 'a:b');
  assert.deepEqual(learnable(two, 'a:a', 5), ['x', 'y']);
});

test('experience: 40 a level, less from the weak and more from the strong', () => {
  assert.equal(needed(5), 200);
  assert.equal(wildXp(5, 5), 50);
  assert.equal(wildXp(5, 7), 35);
  assert.equal(wildXp(1, 30), 3);
  assert.equal(wildXp(20, 5), 400);
});

test('gaining levels teaches moves, fills free places, and lets it grow', () => {
  const b = own('brindew', 4);
  assert.deepEqual(gain(content, b, 100), { levels: 0, learned: [], grew: null });
  const up = gain(content, b, 60);
  assert.deepEqual([up.levels, up.learned, b.level, b.xp], [1, ['base:splash_step'], 5, 0]);
  assert.equal(b.moves.length, 4);
  const more = gain(content, b, needed(5) + needed(6) + needed(7));
  assert.deepEqual(more.learned, ['base:cold_rinse']);
  assert.equal(b.moves.length, 4);
  assert.ok(!b.moves.includes('base:cold_rinse'), 'a full set waits for the player');
  const big = gain(content, b, 5000);
  assert.equal(big.grew, 'base:fontlever');
  assert.equal(b.id, 'base:fontlever');
  assert.ok(big.learned.includes('base:deep_root') === b.level >= 18);
  gain(content, b, 1e6);
  assert.deepEqual([b.level, b.xp], [30, 0]);
  assert.deepEqual(gain(content, b, 100).levels, 0);
});

test('a fighter carries its trait, its moves, and training only from the level it counts', () => {
  const k = { ...own('kilnip'), training: ['hp', 'hp', 'speed'] };
  const stats = content.creatures.get('base:kilnip').stats;
  const at = level => fighterOf(content, { ...k, level });
  assert.equal(at(9).speed, stats.speed);
  assert.equal(at(1).max, stats.hp);
  assert.equal(at(20).speed, stats.speed + 4);
  assert.equal(at(10).max, Math.round((stats.hp + 4) * 1.45));
  assert.equal(at(5).trait.hook, 'low');
  assert.deepEqual(fighterOf(content, own('hushwick')).trait.immune, ['drowsy', 'muddled']);
  const dream = structuredClone(content.creatures.get('base:kilnip'));
  delete dream.trait;
  assert.equal(fighterOf({ ...content, creatures: new Map([['base:kilnip', dream]]) }, k).trait, null);
});

test('for a match everyone is level 20, grown, with four moves', () => {
  const m = forMatch(content, own('kilnip'));
  assert.deepEqual([m.id, m.level, m.moves.length], ['base:brockiln', MATCH_LEVEL, 4]);
  assert.ok(m.moves.includes('base:pot_knock'));
  assert.deepEqual(forMatch(content, { ...own('kilnip'), match: ['base:firing_day'] }).moves, ['base:firing_day']);
  assert.equal(forMatch(content, { ...own('kilnip'), match: ['base:nothing'] }).moves.length, 4);
});

test('nicknames are short and plain', () => {
  assert.equal(cleanNick('  <b>Pots\u202e\u0000  '), 'bPots');
  assert.equal(cleanNick('abcdefghijklmnop').length, 12);
  assert.equal(cleanNick('🫖'.repeat(20)), '🫖'.repeat(12));
});

const coded = (list = team(), c = content, p = packs) => encodeTeam(c, p, list);
const read = (code, c = content, p = packs) => decodeTeam(c, p, code);
test('a team goes into a code and comes out the same', () => {
  const list = team();
  list[0].nick = 'Töpfchen 陶';
  list[1].training = ['hp', 'speed', 'speed'];
  list[2].match = ['base:midnight_bell', 'base:lullaby'];
  const code = coded(list);
  assert.match(code, /^HL1\.[\w-]+$/);
  assert.ok(code.length < 160, `${code.length}`);
  const { team: back } = read(`  ${code.slice(0, 20)}\n${code.slice(20)} `);
  assert.deepEqual(
    back,
    list.map(one => forMatch(content, one)),
  );
});

test('a code names the packs it uses, and only those', () => {
  const both = loadPacks([baseText, marsh]);
  const bird = newOwned(both.content, 2, 'moonmarsh:bitternight', 5);
  const code = coded([bird], both.content, both.packs);
  assert.equal(read(code, both.content, both.packs).team[0].id, 'moonmarsh:bitternight');
  assert.deepEqual(read(code).error, { key: 'codeNeedsPack', gaps: { id: 'moonmarsh', version: '1.0' } });
  assert.ok(read(coded(team(), both.content, both.packs)).team, 'a pack you have but don’t use doesn’t matter');
  const changed = JSON.parse(marsh);
  changed.creatures[0].stats.hp--;
  const other = loadPacks([baseText, JSON.stringify(changed)]);
  assert.deepEqual(read(code, other.content, other.packs).error, {
    key: 'codeOtherPack',
    gaps: { id: 'moonmarsh', version: '1.0', mine: both.packs[1].version },
  });
  const tweak = loadPacks([
    baseText,
    JSON.stringify({
      format: 1,
      id: 'tweak',
      version: '2.1.0',
      name: { en: 'T' },
      authors: ['A'],
      license: 'CC0-1.0',
      patches: [{ target: 'base:brockiln', op: 'add', path: 'stats.hp', value: -9 }],
    }),
  ]);
  assert.equal(read(coded(team(), tweak.content, tweak.packs)).error.gaps.id, 'tweak');
  const off = loadPacks([baseText, marsh], ['moonmarsh']);
  assert.equal(read(code, off.content, off.packs).error.key, 'codeNeedsPack');
});

test('a pack may number its things up to 999', () => {
  const far = JSON.parse(marsh);
  far.creatures[0].num = 999;
  const r = loadPacks([baseText, JSON.stringify(far)]);
  const bird = newOwned(r.content, 2, 'moonmarsh:bitternight', 5);
  assert.equal(read(coded([bird], r.content, r.packs), r.content, r.packs).team[0].id, bird.id);
});

test('creatures without a trait can be sent too', () => {
  const bare = structuredClone(content.creatures.get('base:brockiln'));
  delete bare.trait;
  const c = { ...content, creatures: new Map([...content.creatures, ['base:brockiln', bare]]) };
  assert.ok(read(coded(team(), c), c).team);
});

test('a damaged code says so', () => {
  const code = coded();
  for (const text of [
    '',
    'hello',
    code.slice(0, -3),
    code.slice(0, 30) + (code[30] === 'A' ? 'B' : 'A') + code.slice(31),
    'HL1.',
    'HL1.!!',
    'HL1.AAAA',
    'HL1.A',
    `HL1.${'A'.repeat(3000)}`,
  ])
    assert.equal(read(text).error.key, 'codeCut', text.slice(0, 30));
  assert.equal(read('HL2.abc').error.key, 'codeNewer');
  assert.equal(read('HL12.abc').error.key, 'codeNewer');
});

// A code made by hand, with a right checksum, is still checked for what it says.
const forged = change => {
  const bytes = [...atob(coded(team()).slice(4).replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)).slice(0, -4);
  const made = change(bytes) ?? bytes;
  const sum = crc32(made);
  return `HL1.${btoa(String.fromCharCode(...made, ...[24, 16, 8, 0].map(by => (sum >>> by) & 255)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}`;
};

const HEAD = 15;
const reading = change => read(forged(change)).error?.key; // version, rules, level, packs, then 4 + 1 + 1 + 1 + 4 for base
test('a forged code gets no further than the rules allow', () => {
  assert.equal(
    reading(() => {}),
    undefined,
  );
  assert.equal(
    reading(b => {
      b[0] = 2;
    }),
    'codeNewer',
  );
  assert.equal(
    reading(b => {
      b[1] = 9;
    }),
    'codeNewer',
  );
  assert.equal(
    reading(b => {
      b[2] = 30;
    }),
    'codeBroken',
  );
  assert.equal(
    reading(b => {
      b[3] = 99;
    }),
    'codeBroken',
  );
  assert.equal(
    reading(b => {
      b[HEAD] = 0;
    }),
    'codeBroken',
  );
  assert.equal(
    reading(b => {
      b[HEAD] = 5;
    }),
    'codeBroken',
  );
  assert.equal(
    reading(b => [...b, 1]),
    'codeBroken',
  );
  const at = HEAD + 1;
  assert.equal(
    reading(b => {
      b[at + 1] = 99;
    }),
    'codeIllegal',
    'no such creature',
  );
  assert.equal(
    reading(b => {
      b[at + 1] = 9;
    }),
    'codeIllegal',
    'a Kilnip is grown by level 20',
  );
  assert.equal(
    reading(b => {
      b[at] = 7;
    }),
    'codeIllegal',
    'no such pack',
  );
  assert.equal(
    reading(b => {
      b[at + 5] = 31;
    }),
    'codeIllegal',
    'a move it can’t learn',
  );
  assert.equal(
    reading(b => {
      b[at + 7] = b[at + 5];
    }),
    'codeIllegal',
    'the same move twice',
  );
  assert.equal(
    reading(b => {
      b[at + 3] = 0;
    }),
    'codeIllegal',
    'no moves',
  );
  assert.equal(
    reading(b => {
      b[at + 3] = 200;
      b.splice(at + 4, 0, 1);
    }),
    'codeIllegal',
  );
  assert.equal(
    reading(b => {
      b.splice(at + 12, 1, 1, 9);
    }),
    'codeIllegal',
    'training that doesn’t exist',
  );
  assert.equal(
    reading(b => {
      b.splice(at + 12, 1, 4, 0, 0, 0, 0);
    }),
    'codeIllegal',
    'too much training',
  );
  assert.equal(
    reading(b => b.slice(0, at + 4)),
    'codeIllegal',
  );
  assert.equal(read(forged(() => {})).team.length, 3);
});

test('nothing a stranger types breaks it', () => {
  let seed = 3;
  const next = n => (seed = (Math.imul(seed ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0) % n;
  for (let i = 0; i < 3000; i++) {
    const r = read(
      forged(b => {
        for (let k = 0; k < 3; k++) b[next(b.length)] = next(256);
      }),
    );
    assert.ok(r.team || r.error.key);
  }
});

// ---- To the letter
test('moves are listed by level, whoever could learn them, each once', () => {
  const c = {
    ...content,
    creatures: new Map([
      [
        'a:big',
        {
          moves: [
            [9, 'h'],
            [1, 'a'],
            [4, 'd'],
          ],
        },
      ],
      [
        'a:small',
        {
          grows: { to: 'a:big', level: 6 },
          moves: [
            [6, 'f'],
            [2, 'b'],
            [1, 'a'],
          ],
        },
      ],
    ]),
  };
  assert.deepEqual(learnable(c, 'a:big', 8), ['a', 'b', 'd', 'f']);
  assert.deepEqual(latest(c, 'a:big', 9), ['b', 'd', 'f', 'h']);
  const one = { id: 'a:small', level: 5, xp: 0, moves: ['a'] };
  assert.deepEqual(gain(c, one, 200), { levels: 1, learned: ['f', 'd'], grew: 'a:big' });
  assert.deepEqual(one, { id: 'a:big', level: 6, xp: 0, moves: ['a', 'f', 'd'] });
});

test('a fighter, field by field', () => {
  const f = fighterOf(content, {
    id: 'base:hushwick',
    level: 20,
    moves: ['base:hush_now', 'base:lullaby', 'base:soft_snore'],
    training: ['might', 'guard', 'guard'],
  });
  const from = id => content.moves.get(`base:${id}`);
  const { stats, trait } = content.creatures.get('base:hushwick');
  assert.deepEqual(
    f.moves,
    ['hush_now', 'lullaby', 'soft_snore'].map(id => ({
      id: `base:${id}`,
      type: from(id).type.slice(5),
      power: from(id).power ?? 0,
      breath: from(id).breath,
      priority: from(id).priority ?? 0,
      effects: from(id).effects,
    })),
  );
  assert.ok(f.moves.some(m => m.power) && f.moves.some(m => !m.power));
  assert.deepEqual(
    [f.might, f.guard, f.speed, f.types, f.trait.id, f.trait.effects],
    [stats.might + 4, stats.guard + 8, stats.speed, ['hush'], trait, content.traits.get(trait).effects],
  );
  const quick = [...content.moves].find(([, m]) => m.priority)[0];
  assert.equal(fighterOf(content, { id: 'base:hushwick', level: 5, moves: [quick], training: [] }).moves[0].priority, 1);
});

test('a match team, field by field', () => {
  const all = learnable(content, 'base:brockiln', 20);
  const m = forMatch(content, { ...own('kilnip'), training: ['hp', 'hp', 'hp', 'speed'], nick: 'Pip' });
  assert.deepEqual(m, {
    id: 'base:brockiln',
    level: 20,
    moves: ['base:pot_knock', 'base:glaze_over', 'base:drip_tap', 'base:brick_toss'],
    training: ['hp', 'hp', 'hp'],
    nick: 'Pip',
  });
  assert.deepEqual(forMatch(content, { ...own('kilnip'), moves: ['base:pot_knock'] }).moves, [
    'base:pot_knock',
    ...all.slice(-4).reverse().slice(0, 3),
  ]);
  assert.deepEqual(forMatch(content, { ...own('kilnip'), match: ['base:pot_knock', 'base:nothing'] }).moves, ['base:pot_knock']);
});

test('codes stay readable: these were made earlier', () => {
  const both = loadPacks([baseText, marsh]);
  const bird = { ...newOwned(both.content, 2, 'moonmarsh:bitternight', 5), nick: 'Ö?>' };
  const list = [bird, ...team()];
  const code = coded(list, both.content, both.packs);
  assert.deepEqual(code.slice(0, 4), 'HL1.');
  assert.deepEqual(
    read(code, both.content, both.packs).team.map(o => o.id),
    ['moonmarsh:bitternight', 'base:brockiln', 'base:fontlever', 'base:vigilowl'],
  );
  const small = {
    format: 1,
    id: 'zed',
    version: '3.12.0',
    name: { en: 'Z' },
    authors: ['A'],
    license: 'CC0-1.0',
    requires: { base: '>=1.0.0' },
    creatures: [
      {
        ...content.creatures.get('base:vigilowl'),
        id: 'zed:owl',
        num: 127,
        moves: [
          [1, 'base:hush_now'],
          [1, 'zed:hum'],
        ],
      },
    ],
    moves: [{ ...content.moves.get('base:hush_now'), id: 'zed:hum', num: 300 }],
  };
  const z = loadPacks([baseText, JSON.stringify(small)]);
  assert.deepEqual(z.packs[1].errors, []);
  const zed = coded([{ ...newOwned(z.content, 1, 'zed:owl', 20), training: ['speed'], nick: 'Zo' }], z.content, z.packs);
  const bytes = [...atob(zed.slice(4).replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0));
  const text = word => [word.length, ...new TextEncoder().encode(word)];
  const four = n => [24, 16, 8, 0].map(by => (n >>> by) & 255);
  const hash = i => four(z.packs[i].hash);
  const hush = content.moves.get('base:hush_now').num;
  assert.deepEqual(bytes.slice(0, -4), [
    1,
    1,
    20,
    2,
    ...text('base'),
    1,
    1,
    ...hash(0),
    ...text('zed'),
    3,
    12,
    ...hash(1),
    1,
    1,
    127,
    0,
    2,
    0,
    hush,
    1,
    172,
    2,
    1,
    3,
    ...text('Zo'),
  ]);
  assert.deepEqual(bytes.slice(-4), four(crc32(bytes.slice(0, -4))));
  assert.deepEqual(read(zed, z.content, z.packs).team, [
    { id: 'zed:owl', level: 20, moves: ['base:hush_now', 'zed:hum'], training: ['speed'], nick: 'Zo' },
  ]);
  assert.deepEqual(read(zed).error.gaps, { id: 'zed', version: '3.12' });
});

test('every code can be pasted anywhere, and only a whole one is taken', () => {
  for (let n = 0; n < 120; n++) {
    const list = team();
    list[0].nick = String.fromCodePoint(0x4e00 + n * 37, 0xff + n, 63 + (n % 60)).slice(n % 3);
    const code = coded(list);
    assert.match(code, /^HL1\.[\w-]+$/);
    assert.equal(read(code).team?.[0].nick, forMatch(content, list[0]).nick === cleanNick(list[0].nick) ? cleanNick(list[0].nick) : '');
  }
  const code = coded();
  for (const text of [`x${code}`, `XX1.${code.slice(4)}`, code.replace('.', '!'), `${code}!`, code.replace('HL1.', 'HL1.!')])
    assert.equal(read(text).error.key, 'codeCut', text.slice(0, 9));
  assert.deepEqual(read('hello').error, { key: 'codeCut', gaps: {} });
  assert.equal(read('xHL2.abc').error.key, 'codeCut');
});

test('a forged code: which creature is wrong, and how many moves are right', () => {
  const at = HEAD + 1;
  const which = change => read(forged(change)).error;
  assert.deepEqual(
    which(b => {
      b[at + 1] = 99;
    }),
    { key: 'codeIllegal', gaps: { n: 1 } },
  );
  const one = b => at + 4 + 2 * b[at + 3] + 2;
  assert.deepEqual(
    which(b => {
      b[one(b) + 1] = 99;
    }),
    { key: 'codeIllegal', gaps: { n: 2 } },
  );
  assert.equal(
    reading(b => {
      b.splice(at + 4, 2 * b[at + 3]);
      b[at + 3] = 0;
    }),
    'codeIllegal',
    'no moves at all',
  );
  assert.equal(
    reading(b => {
      b.splice(at + 4, 6);
      b[at + 3] = 1;
    }),
    undefined,
    'one is enough',
  );
  const five = learnable(content, 'base:brockiln', 20)
    .slice(0, 5)
    .map(m => content.moves.get(m).num);
  assert.equal(
    reading(b => {
      b.splice(at + 4, 8, ...five.flatMap(n => [0, n]));
      b[at + 3] = 5;
    }),
    'codeIllegal',
    'five are too many',
  );
  assert.equal(
    reading(b => {
      b.splice(at + 4, 8, ...five.slice(1).flatMap(n => [0, n]));
    }),
    undefined,
  );
});

test('a forged code: how many packs and creatures, and what they are called', () => {
  assert.equal(
    reading(b => {
      b[3] = 33;
    }),
    'codeBroken',
  );
  assert.equal(
    reading(b => {
      b[3] = 32;
    }),
    'codeNeedsPack',
  );
  assert.equal(
    reading(b => [...b.slice(0, HEAD), 0]),
    'codeBroken',
    'nobody at all',
  );
  assert.deepEqual(
    read(
      forged(b => {
        b.splice(4, 5, 30, ...Array(30).fill(120));
      }),
    ).error,
    { key: 'codeNeedsPack', gaps: { id: 'x'.repeat(24), version: '1.1' } },
  );
});

test('only a creature with a single form is small until level 12, not the last form of a pair', () => {
  const creature = (id, more) => [id, { id, types: ['base:x'], stats: { hp: 100, might: 100, guard: 100, speed: 100 }, ...more }];
  const c = {
    ...content,
    creatures: new Map([creature('a:young', { grows: { to: 'a:last', level: 5 } }), creature('a:last'), creature('a:alone')]),
  };
  const might = (id, level) => fighterOf(c, { id, level, moves: [], training: [] }).might;
  assert.equal(might('a:young', 11), might('a:last', 11));
  assert.ok(might('a:alone', 11) < might('a:last', 11));
  assert.equal(might('a:alone', 12), might('a:last', 12));
});
