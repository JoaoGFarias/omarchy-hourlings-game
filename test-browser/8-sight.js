async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // You are never hidden: not behind a house, a mill or a tree, and not in a talk, where the other one is seen too, beside
  // or above the box with the words. Every region, on some of its spots; with everybody you can talk to, from every side.
  const errs = [];
  const $ = id => document.getElementById(id);
  addEventListener('error', e => errs.push(e.message));
  localStorage.clear();
  $('begin').click();
  T.mine();
  T.close();
  let spots = 0;
  let talks = 0;
  let least = 1;
  const check = async (what, other, want) => {
    let k = T.sight(other);
    for (let i = 0; i < 100 && k === null; i++) {
      await new Promise(requestAnimationFrame);
      k = T.sight(other);
    }
    least = Math.min(least, k);
    if (k < want) errs.push(`${what}: ${k.toFixed(2)}`);
  };
  for (const id of ['dawn_valley', 'terraces', 'noon_town', 'kiln_quarter', 'dusk_city', 'night_market', 'dial']) {
    T.goto(`base:${id}`, 0, 0);
    T.arriveAt(`base:${id}`);
    const open = T.open();
    const taken = new Set(T.things().map(t => `${t.x},${t.y}`));
    for (let i = 5; i < open.length; i += 61) {
      const [x, y] = open[i];
      if (taken.has(`${x},${y}`)) continue;
      Object.assign(T.g, { x, y });
      spots++;
      await check(`${id} ${x},${y}`, false, 0.4);
    }
    for (const who of T.things().filter(t => t.kind === 'people'))
      for (const [dx, dy] of [
        [0, 1],
        [0, -1],
        [1, 0],
      ]) {
        if (!open.some(([x, y]) => x === who.x + dx && y === who.y + dy)) continue;
        Object.assign(T.g, { x: who.x + dx, y: who.y + dy });
        T.talkTo(who);
        talks++;
        await check(`${id}, you with ${who.id}`, false, 0.5);
        await check(`${id}, ${who.id}`, true, 0.5);
        T.close();
      }
    await wait(0);
  }
  T.show('title');
  localStorage.clear();
  return JSON.stringify({ ok: !errs.length && spots > 50 && talks > 8, spots, talks, least, errs: errs.slice(0, 8) });
}
