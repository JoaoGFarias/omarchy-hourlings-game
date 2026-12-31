async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // The packs page (a good pack, a bad one, off and on), team codes both ways, a shadow match and two at one computer.
  const errs = [];
  const out = {};
  const $ = id => document.getElementById(id);
  const all = (id, text) => [...$(id).querySelectorAll('button')].find(b => b.textContent === text);
  addEventListener('error', e => errs.push(e.message));
  const W = T.words;
  localStorage.clear();
  $('begin').click();
  T.mine();
  if (T.layer) T.close();
  const bird = {
    id: 'tiny:pip',
    num: 1,
    name: { en: 'Pip' },
    about: { en: '<none>'.replace(/[<>]/g, '') },
    types: ['base:dew'],
    stats: { hp: 60, might: 60, guard: 60, speed: 60 },
    moves: [[1, 'base:drip_tap']],
    likes: [{ when: 'waited' }],
    look: { plan: 'bird', palette: ['#88ccee', '#ffffff', '#335577'], parts: [{ kind: 'eyes', shape: 'round' }] },
  };
  const pack = (id, version, more) =>
    JSON.stringify({
      format: 1,
      id,
      version,
      name: { en: `Pack ${id}` },
      authors: ['A'],
      license: 'MIT',
      requires: { base: '>=1.0.0 <2.0.0' },
      ...more,
    });
  const add = text => {
    T.book('packs');
    const box = $('book').querySelector('textarea');
    box.value = text;
    box.dispatchEvent(new Event('input'));
    all('book', W.packRead).click();
  };
  add(pack('tiny', '1.0.0', { creatures: [bird] }));
  out.added = T.world.packs.length === 2 && T.world.packs[1].state === 'on' && T.world.content.creatures.has('tiny:pip');
  T.close();
  add(pack('worse', '1.0.0', { creatures: [{ ...bird, id: 'worse:pip', types: ['base:dww'] }] }));
  out.badSaid = /base:dew/.test($('book').textContent) && T.world.packs.length === 2;
  T.close();
  add('{ "format": 1,\n oops');
  out.jsonSaid = $('book').querySelectorAll('li').length === 1 && /2/.test($('book').querySelector('li').textContent);
  T.close();
  add(pack('evil', '1.0.0', { creatures: [{ ...bird, id: 'evil:pip', name: { en: '<img src=x onerror=alert(1)>' } }], __proto__x: 1 }));
  out.noMarkup = !document.querySelector('#book img') && T.world.packs.length === 2;
  T.close();
  T.g.store.push({ uid: 77, id: 'tiny:pip', level: 9, xp: 0, moves: ['base:drip_tap'], match: null, training: [], nick: 'Pippo' });
  T.g.uid = 77;
  T.book('packs');
  all('book', W.switchOff).click();
  out.warns = T.world.packs[1].state === 'on' && $('book').querySelector('.told') !== null;
  all('book', W.switchOff).click();
  out.sleeps = T.world.packs[1].state === 'off' && T.g.asleep.length === 1;
  all('book', W.switchOn).click();
  out.wakes = T.g.asleep.length === 0 && T.g.store.some(o => o.nick === 'Pippo');
  T.close();
  const code = T.code();
  T.book('codes');
  const box = () => $('book').querySelectorAll('textarea')[1];
  const enter = text => {
    box().value = text;
    box().dispatchEvent(new Event('input'));
    all('book', W.readCode).click();
  };
  enter(code.slice(0, -3));
  out.cutSaid = $('book').querySelector('.told').textContent === W.codeCut;
  enter(code);
  out.codeRead = !!all('book', W.shadow);
  all('book', W.shadow).click();
  out.shadowPick = T.layer === 'pick';
  all('pick', W.startMatch).click();
  const play = () => {
    let n = 0;
    for (; n < 120 && T.m && T.m.menu !== 'over'; n++) {
      T.tick(1500);
      if (T.layer === 'turn') $('turn').querySelector('button').click();
      T.tick(5);
      if (T.m.menu !== 'over')
        ($('match').querySelector('[data-move]:not(:disabled)') ?? $('match').querySelector('.deck button:not(:disabled)'))?.click();
    }
    const over = T.m?.menu === 'over';
    if (over) {
      $('match').querySelector('.deck .row button').click();
    }
    return over;
  };
  out.shadow = play() && T.layer === 'book';
  out.untouched = !T.g.won.length;
  all('book', W.hotseatOwn).click();
  all('pick', W.startMatch).click();
  out.second = T.layer === 'pick';
  all('pick', W.startMatch).click();
  T.tick(600);
  out.passes = T.layer === 'turn';
  out.hotseat = play();
  T.close();
  T.show('title');
  localStorage.clear();
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, errs });
};
