async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // What is read out: once when something comes within reach, with its key; and I on the pages of the book, in whole lines.
  const errs = [];
  const out = {};
  const $ = id => document.getElementById(id);
  const W = T.words;
  addEventListener('error', e => errs.push(e.message));
  localStorage.clear();
  $('begin').click();
  T.mine();
  const live = [];
  new MutationObserver(() => live.push($('live').textContent)).observe($('live'), { childList: true, characterData: true, subtree: true });
  const key = (k, code) => {
    for (const type of ['keydown', 'keyup'])
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true }));
  };
  const person = T.things().find(t => t.id === 'base:juno');
  const says = W.do_people.replace('{who}', 'Juno');
  const heard = () => live.filter(t => t.includes(says.slice(0, 18)) && t.includes('Juno')).length;
  T.g.x = person.x + 5;
  T.g.y = person.y;
  await wait(900);
  const before = heard();
  T.g.x = person.x + 1;
  await wait(1600);
  out.near = before === 0 && heard() === 1;
  await wait(1500);
  out.once = heard() === 1;
  T.g.x = person.x + 5;
  await wait(700);
  T.g.x = person.x + 1;
  await wait(1600);
  out.again = heard() === 2;
  T.book('journal');
  const lines = T.readOut($('book').querySelector('.page'));
  $('alert').textContent = '';
  key('i', 'KeyI');
  T.tick(2);
  await wait(400);
  const said = $('alert').textContent;
  out.tabFirst = said.startsWith(W.tab_journal);
  out.whole = lines.length > 4 && lines.every(line => said.includes(line));
  out.apart = said.includes(`Kilnip, ${W.type_kiln}, ${W.withYou}`) && !/[a-z][A-Z]/.test(said);
  out.toTheEnd = said.trimEnd().endsWith(`${W.type_hush}.`);
  T.close();
  T.book('packs');
  $('alert').textContent = '';
  key('i', 'KeyI');
  T.tick(2);
  await wait(400);
  out.packs = $('alert').textContent.length > 200 && !/[a-z][A-Z]/.test($('alert').textContent.replace(/JSON/g, ''));
  T.close();
  T.showAll([{ do: 'say', by: 'base:juno', text: 'Hello there.' }]);
  $('alert').textContent = '';
  key('i', 'KeyI');
  T.tick(2);
  await wait(400);
  out.talk = $('alert').textContent.includes('Hello there.') && $('alert').textContent.startsWith('Juno');
  T.show('title');
  localStorage.clear();
  return JSON.stringify({
    ok: !errs.length && Object.values(out).every(Boolean),
    out,
    said: said.slice(0, 260),
    live: live.slice(-4),
    errs,
  });
};
