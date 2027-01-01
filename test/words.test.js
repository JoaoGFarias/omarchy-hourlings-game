// Every language says everything, and everything the game asks for is there to be said.
import { test, assert } from '../testlib/soft.js';
import fs from 'node:fs';

const src = new URL('../src/', import.meta.url);
const read = name => fs.readFileSync(new URL(name, src), 'utf8');
const WORDS = new Function(
  `${read('words.js')}\nconst OWN = Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [l, Object.keys(w)]));\n${read('shared/words.js')}\nreturn { WORDS, SHARED_WORDS, OWN };`,
)();
const forms = entry => (typeof entry === 'string' ? [entry] : Object.values(entry));
const gaps = entry => [...new Set(forms(entry).flatMap(text => text.match(/\{[^}]+\}/g) ?? []))].sort().join(' ');

test('the pack the tests use is the example', () => {
  assert.equal(read('../testlib/moonmarsh.json'), read('../examples/moonmarsh.json'));
});

test('the game speaks every language the shared words do', () =>
  assert.deepEqual(Object.keys(WORDS.OWN).sort(), Object.keys(WORDS.SHARED_WORDS).sort()));
for (const [name, all] of [
  [
    'the game',
    Object.fromEntries(Object.entries(WORDS.OWN).map(([l, keys]) => [l, Object.fromEntries(keys.map(k => [k, WORDS.WORDS[l][k]]))])),
  ],
  ['every game', WORDS.SHARED_WORDS],
]) {
  for (const lang of Object.keys(all))
    test(`${lang} has all the words of ${name}, with the same gaps and keys`, () => {
      assert.deepEqual(Object.keys(all[lang]).sort(), Object.keys(all.en).sort());
      for (const [key, entry] of Object.entries(all[lang])) {
        assert.equal(gaps(entry), gaps(all.en[key]), `${lang} ${key}`);
        for (const text of forms(entry)) assert.ok(text.trim() === text && text.length, `${lang} ${key}`);
        // A text that counts has the forms its language has: one and other, and in Chinese only other. Portuguese,
        // Spanish and French also have "many", for whole millions, which no game reaches: those get other.
        assert.equal(typeof entry, typeof all.en[key], `${lang} ${key} counts, or doesn't, as in English`);
        if (typeof entry !== 'string')
          assert.deepEqual(
            Object.keys(entry).sort(),
            new Intl.PluralRules(lang)
              .resolvedOptions()
              .pluralCategories.filter(form => form !== 'many')
              .sort(),
            `${lang} ${key}`,
          );
      }
    });
}

// The 6,763 characters of GB 2312, the standard set of Simplified Chinese. A Traditional one isn't among them.
const simplified = new Set(
  Array.from({ length: 72 * 94 }, (_, i) => new TextDecoder('gbk').decode(Uint8Array.of(0xb0 + Math.floor(i / 94), 0xa1 + (i % 94)))),
);
// The title may stay as it is: a name can.
test('Chinese is Simplified, translated, and has its own punctuation', () => {
  for (const [key, entry] of Object.entries(WORDS.WORDS.zh))
    for (const text of forms(entry)) {
      assert.deepEqual(
        [...text].filter(c => /\p{Script=Han}/u.test(c) && !simplified.has(c)),
        [],
        `zh ${key}: Traditional, or too rare for some fonts`,
      );
      assert.doesNotMatch(text, /\p{Script=Han}\s?[,.!?:;()]|[,.!?:;()]\s?\p{Script=Han}/u, `zh ${key}: use ，。！？：；（）`);
      if (
        key !== 'title' &&
        /[a-z]{3}/i.test(
          forms(WORDS.WORDS.en[key])
            .join(' ')
            .replace(/\{[^}]+\}/g, ''),
        )
      )
        assert.match(text, /\p{Script=Han}/u, `zh ${key} is still in English`);
    }
});

test('every text the page asks for exists', () => {
  const files = [
    'page.html',
    ...fs.readdirSync(src).filter(f => f.endsWith('.js')),
    ...fs.readdirSync(new URL('shared/', src)).map(f => `shared/${f}`),
  ];
  const asked = new Set();
  for (const file of files)
    for (const [, a, b, c, d] of read(file).matchAll(
      /data-say="(\w+)"|(?<![\w$])say\('(\w+)'|(?<![\w$])say\([^'()]*\? '(\w+)' : '(\w+)'|fill\([^,]+, '(\w+)'/g,
    ))
      for (const key of [a, b, c, d]) if (key) asked.add(key);
  assert.ok(asked.size > 20);
  assert.deepEqual(
    [...asked].filter(key => !WORDS.WORDS.en[key]),
    [],
  );
});

// Keys made up at run time: every kind of thing the rules can name has its words.
test('whatever the rules can say has words', async () => {
  const [battle, packs, minds, tale] = await Promise.all(['battle', 'packs', 'minds', 'tale'].map(name => import(`../src/${name}.js`)));
  const sources = ['battle', 'packs', 'team'].map(name => read(`${name}.js`)).join('\n');
  const all = [];
  for (const type of battle.DIAL) all.push(`type_${type}`);
  for (const status of battle.STATUSES) all.push(`status_${status}`, `ev_${status}`);
  for (const like of Object.keys(battle.LIKES)) all.push(`like_${like}`);
  for (const mind of minds.MINDS) all.push(`mind_${mind}`);
  for (const [, key] of sources.matchAll(
    /(?:bad\(\w+, (?:[^,`']+|'[^']*'|`[^`]*`), |stop\(|broken\(p, (?:'[^']*'|`[^`]*`), |key: )'(\w+)'/g,
  ))
    all.push(`bad_${key}`);
  for (const [, key] of sources.matchAll(/no\('(\w+)'/g)) all.push(key);
  for (const [, how] of sources.matchAll(/how: '(overreach|tire|smoulder)'/g)) all.push(`hurt_${how}`);
  for (const [, why] of sources.matchAll(/trusts\(s, -?\d+, '(\w+)'/g)) all.push(`why_${why}`);
  for (const e of battle.EFFECTS) if (!['status', 'breath', 'tire'].includes(e)) all.push(`fx_${e}`);
  for (const angle of [0, 1, 2, 3, 4, 5, 6, 7])
    all.push(`to_${tale.heading(Math.cos((angle * Math.PI) / 4), Math.sin((angle * Math.PI) / 4))}`);
  for (const tab of ['journal', 'team', 'packs', 'codes', 'places']) all.push(`tab_${tab}`);
  for (const kind of ['people', 'creatures', 'gifts', 'sign', 'clock', 'camp']) all.push(`do_${kind}`);
  assert.ok(all.length > 90, `${all.length}`);
  assert.ok(packs.KINDS.length);
  assert.deepEqual(
    [...new Set(all)].filter(key => !WORDS.WORDS.en[key]),
    [],
  );
});

// The words of the world itself are in the packs.
test('the base pack and the example speak every language, and their Chinese is Simplified', () => {
  const langs = ['de', 'en', 'es', 'fr', 'pt', 'zh'];
  let seen = 0;
  const look = (v, path) => {
    if (typeof v !== 'object' || v === null) return;
    if (typeof v.en !== 'string') {
      for (const [key, one] of Object.entries(v)) look(one, `${path}.${key}`);
      return;
    }
    seen++;
    const name = /\.name$/.test(path) && Object.keys(v).length === 2;
    assert.deepEqual(Object.keys(v).sort(), name ? ['en', 'zh'] : langs, path);
    for (const text of Object.values(v)) assert.ok(text.trim() === text && text.length, path);
    assert.deepEqual(
      [...v.zh].filter(c => /\p{Script=Han}/u.test(c) && !simplified.has(c)),
      [],
      `${path}: Traditional`,
    );
    assert.match(v.zh, /\p{Script=Han}/u, path);
    assert.doesNotMatch(v.zh, /\p{Script=Han}\s?[,.!?:;()]|[,.!?:;()]\s?\p{Script=Han}/u, path);
  };
  look(JSON.parse(read('base-pack.json')), 'base');
  look(JSON.parse(read('../examples/moonmarsh.json')), 'moonmarsh');
  assert.ok(seen > 100, `${seen}`);
});
