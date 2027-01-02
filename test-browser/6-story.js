async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // The whole chapter through the page itself: every talk, both rivals, the end screen, and on again. repeat 2: winding the clock, then leaving it still.
  const errs = [];
  const out = {};
  const $ = id => document.getElementById(id);
  addEventListener('error', e => errs.push(e.message));
  const still = localStorage.getItem('still') === 'yes';
  localStorage.clear();
  $('begin').click();
  const talks = () => {
    for (let i = 0; i < 60 && T.layer === 'talk'; i++) {
      const all = $('talk').querySelectorAll('button');
      all[still ? all.length - 1 : 0].click();
    }
  }; // two answers: wind it, or leave it
  const match = invite => {
    for (let i = 0; i < 90 && T.m; i++) {
      T.tick(1500);
      if (!T.m) break;
      if (T.m.menu === 'over') {
        $('match').querySelector('.deck .row button').click();
        break;
      }
      const all = [...$('match').querySelectorAll('.deck button:not(:disabled)')];
      const ripe = $('match').querySelector('.ripe:not(:disabled)');
      const strong = all.find(b => b.dataset.move && b.querySelector('.strong'));
      (ripe ?? (invite ? all.find(b => b.textContent === T.words.rest) : strong) ?? all.find(b => b.dataset.move) ?? all[0]).click();
    }
  };
  const visit = id => {
    for (let i = 0; i < 4; i++) {
      const t = T.things().find(t => t.id === id);
      if (!t) return;
      T.meet(t);
      talks();
      if (T.layer === 'pick') {
        for (const one of T.g.team) one.level = 25;
        $('pick').querySelector('.row button').click();
        match(false);
        talks();
        continue;
      }
      return;
    }
  };
  talks();
  visit('base:wenna');
  visit('base:idris');
  for (let i = 0; i < 9 && T.g.team.length < 2; i++) {
    T.g.resting = {};
    T.meet(T.things().find(t => t.kind === 'creatures'));
    match(true);
    talks();
  }
  out.friend = T.g.team.length === 2;
  visit('base:corin');
  out.corin = T.g.won.includes('base:corin_dawn');
  visit('base:wenna');
  out.chose = T.g.flags.includes('base:dawn_still') === still && T.g.flags.includes('base:dawn_wound') === !still;
  visit('base:marisol');
  talks();
  out.marisol = T.g.won.includes('base:marisol_dawn');
  // The clock strikes first, with nothing over it; then, by itself, the page.
  out.moment = T.state === 'ending' && !document.querySelector('.screen.show') && !!T.ending && !T.ending.last;
  for (let i = 0; i < 100 && T.state === 'ending'; i++) await wait(100);
  out.ended = T.state === 'won' && $('over-detail').textContent.length > 20;
  $('again').click();
  out.goesOn = T.state === 'playing' && T.layer === null && T.g.team.length === 2 && !T.ending;
  // The end of the whole story has a page of its own, with what became of each hour. A main key goes straight to it.
  T.goto('base:dial', 19, 22, ['base:home', 'base:dawn_shared', 'base:noon_dusk']);
  T.end('base:six_hands');
  out.grand = T.state === 'ending' && T.ending.last;
  await wait(800);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
  dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
  for (let i = 0; i < 40 && T.state === 'ending'; i++) await wait(50);
  const told = [...$('roll').children].map(li => li.textContent);
  out.roll =
    T.state === 'won' &&
    told.length === 6 &&
    told[0].includes(T.words.fate_shared) &&
    told[1].includes(T.words.fate_stays) &&
    told[2].includes(T.words.fate_moves);
  out.otherTitle = $('over-title').textContent === T.words.storyDone && $('over').classList.contains('grand');
  $('again').click();
  await wait(200);
  out.putBack = T.state === 'playing' && !T.ending && !$('over').classList.contains('grand');
  T.show('title');
  localStorage.clear();
  if (!still) localStorage.setItem('still', 'yes');
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), still, out, state: T.state, errs });
}
