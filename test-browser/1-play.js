async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // repeat 2: once to play, and once more after a reload.
  // Plays the valley: the opening, walking, a creature that joins, a rival match, and the save after a reload.
  const errs = [];
  const out = {};
  const $ = id => document.getElementById(id);
  addEventListener('error', e => errs.push(e.message));
  if (localStorage.getItem('was')) {
    const was = JSON.parse(localStorage.getItem('was'));
    $('begin').click();
    out.kept = T.g.team.length === was.team && Math.abs(T.g.x - was.x) < 0.01 && T.g.team[0].level === was.level;
    localStorage.clear();
    return JSON.stringify({ ok: !errs.length && out.kept, out, errs });
  }
  localStorage.clear();
  $('begin').click();
  out.talks = T.layer === 'talk' && $('talk').textContent.length > 20;
  T.mine();
  out.opened = T.layer === null;
  const x = T.g.x;
  const y = T.g.y;
  for (const [code, key] of [
    ['ArrowRight', 'ArrowRight'],
    ['ArrowUp', 'ArrowUp'],
  ]) {
    dispatchEvent(new KeyboardEvent('keydown', { code, key }));
    T.tick(90);
    dispatchEvent(new KeyboardEvent('keyup', { code, key }));
  }
  out.walks = Math.hypot(T.g.x - x, T.g.y - y) > 0.5;
  T.tick(60);
  const press = b => {
    if (b) b.click();
    T.tick(300);
  };
  const settle = () => {
    for (let i = 0; i < 40 && T.m; i++) {
      const over = T.m.menu === 'over';
      T.tick(600);
      if (T.m?.menu === 'over') {
        press($('match').querySelector('.deck .row button'));
        return over;
      }
    }
  };
  const pal = T.things().find(t => t.kind === 'creatures');
  const before = T.g.team.length;
  const had = pal.id;
  // Trust is earned with quiet turns; a rest is one. Several meetings if needed, resting at the camp between.
  for (let round = 0; round < 9 && T.g.team.length === before; round++) {
    T.g.resting = {};
    const it = T.things().find(t => t.id === had);
    T.meet(it);
    T.tick(400);
    for (let i = 0; i < 14 && T.m && T.m.menu !== 'over'; i++) {
      const all = [...$('match').querySelectorAll('.deck button:not(:disabled)')];
      const ripe = $('match').querySelector('.ripe:not(:disabled)');
      const rest = all.find(b => b.textContent === T.words.rest);
      press(ripe ?? rest ?? all[0]);
      T.tick(1200);
    }
    settle();
    T.mine();
    if (T.layer) T.close();
  }
  out.joined = T.g.team.length === before + 1;
  out.journal = T.g.journal[had]?.joined === 1;
  T.showAll([{ do: 'fight', rival: 'base:corin_dawn' }]);
  out.pick = T.layer === 'pick' && $('pick').querySelectorAll('button.mon').length === T.g.team.length;
  for (const one of T.g.team) one.level = 25;
  $('pick').querySelector('.row button').click();
  T.tick(300);
  let turns = 0;
  for (; turns < 60 && T.m && T.m.menu !== 'over'; turns++) {
    T.tick(1200);
    if (T.m?.menu === 'over') break;
    press($('match').querySelector('[data-move]:not(:disabled)') ?? [...$('match').querySelectorAll('.deck button:not(:disabled)')][0]);
    T.tick(1200);
  }
  out.over = T.m?.menu === 'over';
  out.won = T.m?.state.over.winner === 0;
  settle();
  out.recorded = T.g.won.includes('base:corin_dawn');
  T.mine();
  if (T.layer) T.close();
  T.show('paused');
  dispatchEvent(new Event('pagehide'));
  localStorage.setItem('was', JSON.stringify({ team: T.g.team.length, x: T.g.x, level: T.g.team[0].level }));
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, turns, errs });
};
