// ---- The game: input, screens and sound, over the rules in tale.js and battle.js. The frame calls build once,
// reset for each start, update 120 times a second while playing, and draw on every picture.
const BASE_PACK = new TextDecoder().decode(Uint8Array.from(atob('@file base-pack.json'), c => c.charCodeAt(0)));
const VIEW = { up: 5, back: 8.8, ahead: 5 };
const SPEED = 4.3;
const LAYERS = ['talk', 'match', 'pick', 'turn', 'book'];
const roll = n => Math.floor(random() * n);
let behind_ = null;
let game = null;
let world = null;
let layer = null;
let clock_ = 0;
let me_ = null;
let folk = new Map();
let way = null;
let goal_ = null;
let saveIn = 0;
let moving_ = false;
let back_ = false;
let waitExit = 0;
let spot_ = 0;
let wantBook = null;
let wantNew = false;
let resume_ = false;
let begun_ = false;
let finished = null;
let fast = false;
const inWords = t => t[LANG] ?? t.en;
const nameOf = (kind, id) => {
  const one = find(world.content, kind, id);
  return one ? inWords(one.name) : id;
};

const called = one => one.nick || nameOf('creatures', one.id ?? one.creature);
const typeWord = type => say(`type_${type}`);
const typesOf = id => find(world.content, 'creatures', id).types.map(t => t.split(':')[1]);
const skill = () => saved.get('skill', 'normal');
const count_ = id => game.gifts[id] ?? 0;

// Makes a piece of the page. Text always goes in as text, never as markup: some of it comes from packs.
function make(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props))
    if (k === 'class') el.className = v;
    else if (k === 'label') el.setAttribute('aria-label', v);
    else if (k === 'pressed') {
      el.setAttribute('aria-pressed', v);
      el.classList.toggle('on', v);
    } else if (k === 'css') Object.assign(el.style, v);
    else if (v !== undefined) el[k] = v;
  el.append(...kids.filter(kid => kid !== null && kid !== undefined && kid !== false));
  return el;
}

// named: the hour is told by this sign alone, so it needs its word.
function icon(type, size = 20, named = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  if (named) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', typeWord(type));
  } else svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'hour');
  path.setAttribute('d', HOURS[type][1]);
  path.setAttribute('fill', readable(HOURS[type][0], PALETTE.background, 3));
  svg.append(path);
  return svg;
}

const typeTag = type => make('span', { class: 'type' }, icon(type), typeWord(type));
const picture = (canvas, size, dark = false) => {
  const c = make('canvas', { width: size * 2, height: size * 2, class: dark ? 'dark' : '' });
  c.style.width = c.style.height = `${size}px`;
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d').drawImage(canvas, 0, 0, size * 2, size * 2);
  return c;
};

// The six hours as a clock. marked: the types to ring, with what each one is good for said below it.
function dial(size, marked = []) {
  const box = make('div', { class: 'dial', css: { width: `${size}px`, height: `${size}px` } });
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', say('dialRule'));
  DIAL.forEach((type, i) => {
    const a = (i / 6) * TAU - TAU / 4;
    const m = marked.length ? strength(multiplier(type, marked)) : 'even';
    box.append(
      make(
        'span',
        {
          class: `at ${marked.includes(type) ? 'is' : ''} ${m}`,
          css: { left: `${50 + Math.cos(a) * 36}%`, top: `${50 + Math.sin(a) * 36}%` },
        },
        icon(type, size / 6.4),
        m === 'strong' ? make('b', {}, '▲') : null,
      ),
    );
  });
  return box;
}

// ---- Packs and saves
function loadWorld() {
  const kept = saved.get('packs', {});
  const files = Array.isArray(kept.files) ? kept.files.filter(f => typeof f === 'string') : [];
  const off = Array.isArray(kept.off) ? kept.off : [];
  world = { ...loadPacks([BASE_PACK, ...files], off), files, off };
  for (const p of world.packs)
    if (p.errors.length) log('warn', 'pack', { id: p.id, errors: p.errors.slice(0, 3).map(e => `${e.path} ${e.key}`) });
  if (world.packs[0].state !== 'on') throw Error('the base pack is broken');
}

function keepPacks(files, off) {
  keep();
  const was = saved.get('packs', {});
  saved.set('packs', { files, off });
  if (JSON.stringify(saved.get('packs', {})) !== JSON.stringify({ files, off })) {
    saved.set('packs', was);
    return false;
  }
  loadWorld();
  game = mend(world.content, JSON.parse(JSON.stringify(game))) ?? newGame(world.content);
  enter();
  keep();
  return true;
}

function keep() {
  saveIn = 6;
  if (!FIXED_SEED && game)
    saved.set('game', {
      ...game,
      packs: world.packs.filter(p => p.state === 'on').map(({ id, version, hash }) => ({ id, version, hash })),
    });
}

function build() {
  buildGlow(0.2, 0.94);
  buildSky();
  loadWorld();
  for (const id of LAYERS) $(id).hidden = true;
  for (const [id, act] of [
    ['b-journal', () => openBook('journal')],
    ['b-team', () => openBook('team')],
    ['b-packs', () => openBook('packs')],
    ['b-codes', () => openBook('codes')],
    ['b-places', () => openBook('places')],
  ]) {
    $(id).onclick = act;
    $(id).textContent = `${say(`tab_${id.slice(2)}`)} ${{ journal: 'J', team: 'T', packs: 'K', codes: 'C', places: 'L' }[id.slice(2)]}`;
  }
  for (const [id, tab] of [
    ['t-packs', 'packs'],
    ['t-codes', 'codes'],
  ])
    $(id).onclick = () => {
      wantBook = tab;
      startRound();
    };
  $('fresh').onclick = () => freshStart();
  $('skills').append(
    ...MINDS.map(mind =>
      make('button', {
        textContent: say(`mind_${mind}`),
        pressed: skill() === mind,
        onclick: event => {
          saved.set('skill', mind);
          for (const b of $('skills').querySelectorAll('button')) {
            b.classList.toggle('on', b === event.currentTarget);
            b.setAttribute('aria-pressed', b === event.currentTarget);
          }
        },
      }),
    ),
  );
  // Typing in a field is for the field, and Esc leaves the layer before it pauses the game.
  addEventListener(
    'keydown',
    event => {
      if (event.target.matches?.('textarea, input') && !event.target.readOnly) {
        if (event.key === 'Escape') {
          event.target.blur();
          $('book').querySelector('.tabs button.on')?.focus();
        }
        event.stopImmediatePropagation();
        return;
      }
      if (event.key === 'Escape' && state === 'playing' && layer === 'book' && !event.repeat) {
        event.stopImmediatePropagation();
        event.preventDefault();
        leaveBook();
      }
      // A key held down must not run through one page after another.
      if (event.repeat && layer && ['Enter', 'Space'].includes(event.code)) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true,
  );
  addEventListener('pagehide', () => {
    if (state !== 'title') keep();
  });
  addEventListener('blur', () => {
    if (state === 'playing' && !window.T) show('paused');
  });
  me_ = figure(menderPicture(false), null, 2);
  behind_ = seenThrough(me_);
}

function freshStart() {
  if (saved.get('game', null) && $('fresh').dataset.sure !== 'yes') {
    $('fresh').dataset.sure = 'yes';
    fill($('fresh'), 'newSure');
    tell(spoken('newSure'));
    return;
  }
  wantNew = true;
  startRound();
}

const screenInput = key => (key === 'n' ? (freshStart(), true) : false);
function resized() {
  fitPixels();
}

function reset() {
  if (!resume_) {
    const was = wantNew ? null : saved.get('game', null);
    game = mend(world.content, was) ?? newGame(world.content);
    if (was && !game.quests) saved.set('game-old', was);
  }
  const fresh = !Object.keys(game.quests).length;
  resume_ = wantNew = false;
  finished = null;
  bout = null;
  queue.length = 0;
  $('fresh').dataset.sure = '';
  fill($('fresh'), 'newKey');
  enter();
  if (!begun_) {
    begun_ = true;
    return;
  } // the page has only just loaded: the world is there behind the title, and waits
  queue.push(...advance(world.content, game, { asked: true }));
  if (wantBook) {
    openBook(wantBook);
    wantBook = null;
  } else if (queue.length) nextShow();
  else if (!fresh) tell(standing());
}

function enter() {
  way = goal_ = null;
  closeLayer();
  endEnding();
  buildLand(world.content, game);
  buildStage(world.content, game);
  for (const one of folk.values()) drop(one.f);
  folk.clear();
  meetFolk();
  fillHud();
  lookAt(true);
  shadows(true);
  renderer.shadowMap.needsUpdate = true;
  score = Object.values(game.journal).reduce((n, one) => n + one.joined, 0);
}

function meetFolk() {
  const now = things(world.content, game);
  const keys = new Set(now.map(t => t.key));
  for (const [key, one] of folk)
    if (!keys.has(key)) {
      drop(one.f);
      folk.delete(key);
    }
  for (const thing of now)
    if (!folk.has(thing.key) && ['people', 'creatures', 'gifts'].includes(thing.kind)) {
      const f =
        thing.kind === 'people'
          ? figure(personPicture(world.content, thing.id), null, 2, { kind: 'breathe', speed: 0.7 })
          : thing.kind === 'creatures'
            ? figure(
                portrait(world.content, thing.id),
                portrait(world.content, thing.id, true),
                1.55,
                find(world.content, 'creatures', thing.id).look.idle,
              )
            : figure(giftPicture(thing.id), null, 0.8, { kind: 'float', speed: 1 });
      f.group.position.set(thing.x, 0, thing.y);
      folk.set(thing.key, { f, thing: thing });
    }
}

const giftPicture = id =>
  paper(`gift ${id}`, pen => {
    const tone = ['#7fe0e0', '#ffcf5a', '#c9a36b', '#ffb347', '#fff0c4', '#e88a5a', '#b46ad0'][
      [...find(world.content, 'gifts', id).id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 7
    ];
    const line = w => {
      pen.lineWidth = w;
      pen.strokeStyle = '#4a3140';
      pen.lineJoin = 'round';
      pen.stroke();
    };
    oval(pen, 0, -78, 46, 40);
    pen.fillStyle = tone;
    pen.fill();
    line(7);
    oval(pen, -14, -92, 13, 9);
    pen.fillStyle = 'rgba(255,255,255,.7)';
    pen.fill();
    smooth(pen, [
      [-66, -66],
      [66, -66],
      [50, -6],
      [-50, -6],
    ]);
    pen.fillStyle = '#d99a5c';
    pen.fill();
    line(7);
    for (const x of [-26, 0, 26]) {
      pen.beginPath();
      pen.moveTo(x, -58);
      pen.lineTo(x * 0.8, -12);
      line(4);
    }
  });
// The newest task that isn't done; the last one done, if there is nothing to do.
const goalNow = () => {
  const all = goals(world.content, game);
  return all.findLast(one => !one.done) ?? all.at(-1);
};

function fillHud() {
  put_('area', inWords(world.content.areas.get(game.area).name));
  const now = goalNow();
  put_('task', now ? inWords(now.text) : '');
}

function herald(text, seconds = 2.2) {
  $('herald').textContent = text;
  $('herald').className = 'show';
  clearTimeout(herald.timer);
  herald.timer = setTimeout(() => {
    $('herald').className = '';
  }, seconds * 1000);
}

// ---- Layers over the world: talking, matches, choosing three, handing over, and the book
function openLayer(name) {
  layer = name;
  for (const id of LAYERS) $(id).hidden = id !== name;
  for (const id of ['hud', 'panel', 'mirror']) $(id).inert = true;
  $('hud').hidden = $('panel').hidden = true;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  aimLayer();
}

function closeLayer() {
  layer = null;
  talker = null;
  for (const id of LAYERS) $(id).hidden = true;
  $('hud').hidden = $('panel').hidden = false;
  if (state === 'playing') for (const id of ['hud', 'panel', 'mirror']) $(id).inert = false;
  document.activeElement?.blur();
  fillHud();
}

const leaveBook = () => {
  closeLayer();
  if (queue.length) nextShow();
};

const reachable = () => [...$(layer).querySelectorAll('button, textarea, input')].filter(b => !b.disabled && b.getClientRects().length);
function aimLayer() {
  const all = reachable();
  (all.find(b => b.dataset.first) ?? all[0])?.focus({ preventScroll: true });
}

// Arrow keys go to the nearest thing on that side.
function steer(dx, dy) {
  const from = document.activeElement?.getBoundingClientRect();
  const all = reachable();
  if (!from || !$(layer).contains(document.activeElement)) {
    aimLayer();
    return;
  }
  const mid = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
  const [x, y] = mid(from);
  let best = null;
  let least = Infinity;
  for (const b of all) {
    if (b === document.activeElement) continue;
    const r = b.getBoundingClientRect();
    const [i, j] = mid(r);
    const on = dx ? (dx > 0 ? r.left - from.left : from.right - r.right) : dy > 0 ? r.top - from.top : from.bottom - r.bottom;
    const gap = dx ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
    const far = Math.abs(dx ? i - x : j - y) + gap * 4 + Math.abs(dx ? j - y : i - x) * 0.3;
    if (on > 3 && !(dx && gap > 0) && far < least) {
      least = far;
      best = b;
    }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest' });
    sound(420, 0.03, 'triangle', 430, 0.05);
  }
}

// ---- What the story shows, one thing after another
const queue = [];
function nextShow() {
  const one = queue.shift();
  if (!one) {
    if (layer === 'talk') closeLayer();
    meetFolk();
    keep();
    if (finished) {
      const done = finished;
      finished = null;
      resume_ = true;
      sound(523, 0.4, 'triangle', 784, 0.15);
      score = Object.values(game.journal).reduce((n, j) => n + j.joined, 0);
      const chapter = chapterOf(world.content, done);
      const says = { quest: nameOf('quests', done), n: score };
      beginEnding(chapter);
      endRound(
        true,
        chapter.last
          ? { title: say('storyDone'), detail: say('storySays', says) }
          : { title: say('chapterDone'), detail: say('chapterSays', says) },
      );
      if (chapter.last) rollCall();
    }
    return;
  }
  if (one.do === 'quest') {
    herald(nameOf('quests', one.quest), 3);
    sound(392, 0.3, 'triangle', 587, 0.12);
    nextShow();
    return;
  }
  // A chapter ends with the quest its phase names; other quests end with a word.
  if (one.do === 'done') {
    if (chapterOf(world.content, one.quest)) finished = one.quest;
    else herald(say('questDone', { quest: nameOf('quests', one.quest) }), 3);
    nextShow();
    return;
  }
  if (one.do === 'fight') {
    openPick({ kind: 'rival', rival: one.rival });
    return;
  }
  talker = one.by ? (personNear(one.by) ?? talker) : talker;
  const who = one.by ? nameOf('people', one.by) : one.gift ? say('gotGift') : '';
  const text = one.gift
    ? say('gave', { n: one.count, gift: nameOf('gifts', one.gift) })
    : typeof one.text === 'string'
      ? one.text
      : inWords(one.text);
  const art = one.by
    ? personPicture(world.content, one.by)
    : one.gift
      ? giftPicture(one.gift)
      : one.creature
        ? portrait(world.content, one.creature)
        : null;
  if (one.gift) sound(660, 0.16, 'triangle', 990, 0.12);
  else sound(300 + (one.by ?? 'x').length * 11, 0.05, 'triangle', 330, 0.07);
  const choices_ =
    one.do === 'ask'
      ? one.options.map((option, n) =>
          make('button', {
            textContent: typeof option === 'string' ? option : inWords(option),
            onclick: () => {
              if (one.act) one.act(n);
              else {
                const was = JSON.stringify(mood(world.content, game));
                queue.unshift(...answer(world.content, game, one.quest, n));
                if (JSON.stringify(mood(world.content, game)) !== was) {
                  buildLand(world.content, game);
                  buildStage(world.content, game);
                  renderer.shadowMap.needsUpdate = true;
                }
              }
              nextShow();
            },
          }),
        )
      : [make('button', { textContent: say('goOn'), onclick: nextShow })];
  $('talk').replaceChildren(
    make(
      'div',
      { class: 'box' },
      art ? picture(art, 116) : null,
      make(
        'div',
        { class: 'words' },
        who ? make('h2', { textContent: who }) : null,
        make('p', { textContent: text }),
        make('div', { class: `row ${one.do === 'ask' ? 'ask' : ''}` }, ...choices_),
      ),
    ),
  );
  openLayer('talk');
  tell(sentences([who, text], LANG));
}

const showAll = list_ => {
  queue.push(...list_);
  nextShow();
};

// ---- Walking about
// What a box says, one line for each of its lines, with the pieces of a line kept apart.
const pieces = el =>
  el.nodeType === 3
    ? [el.textContent.trim()]
    : el.nodeType !== 1 || el.type === 'file'
      ? []
      : el.hasAttribute('aria-label')
        ? [el.getAttribute('aria-label')]
        : [...el.childNodes].flatMap(pieces).filter(Boolean);
function readOut(el) {
  return el.disabled
    ? []
    : el.matches('button, p, h2, h3, li, [aria-label]') || !el.querySelector('div, button, p, h2, h3, ul, textarea, input')
      ? [listed(pieces(el), LANG)].filter(Boolean)
      : [...el.children].flatMap(readOut);
}

const steps = n => say('steps', { n: Math.max(1, Math.round(n)) });
const thingName = t => (['creatures', 'people', 'gifts'].includes(t.kind) ? nameOf(t.kind, t.id) : say(`thing_${t.kind}`));
const whereIs = t => say('whereIs', { what: thingName(t), where: say(`to_${heading(t.x - game.x, t.y - game.y)}`), far: steps(t.far) });
function standing() {
  const now = goalNow();
  const near = nearby(world.content, game).slice(0, 4);
  return sentences([inWords(world.content.areas.get(game.area).name), now && inWords(now.text), ...near.map(whereIs)], LANG);
}

function describe() {
  const near = nearby(world.content, game);
  spot_ = clamp(spot_, 0, Math.max(0, near.length - 1));
  mirror(say('places'), near.map(whereIs), spot_, i => goTo(near[i]));
}

function goTo(t) {
  closeLayer();
  way = route(world.content.areas.get(game.area), game, t) ?? null;
  goal_ = t;
  if (way) tell(say('walkingTo', { what: thingName(t) }));
  else {
    goal_ = null;
    urge(say('noWay'));
  }
}

const clockSays = () => {
  const now = mood(world.content, game);
  return now.clock ? inWords(now.clock) : say(now.going ? 'clockGoes' : 'clockStill');
};

// You go and stand beside somebody, face to face.
function standBy(who) {
  Object.assign(game, beside(world.content.areas.get(game.area), game, who, things(world.content, game)));
  me_.face = Math.sign(who.x - game.x) || me_.face;
  back_ = false;
  talker = folk.get(who.key)?.f ?? null;
}

function interact(thing) {
  way = goal_ = null;
  if (thing.kind === 'people') {
    standBy(thing);
    showAll(talk(world.content, game, thing.id));
  } else if (thing.kind === 'creatures') {
    const made = meet(world.content, game, thing, roll);
    startMatch({ kind: 'wild', thing: thing, mind: 'gentle', habits: [] }, made, [game.team.slice(0, IN_MATCH), made.foes]);
  } else if (thing.kind === 'sign') showAll((world.content.areas.get(game.area).signs ?? []).map(text => ({ do: 'say', text })));
  else if (thing.kind === 'clock') showAll([{ do: 'say', text: clockSays() }]);
  else if (thing.kind === 'camp') {
    game.resting = {};
    meetFolk();
    sound(330, 0.3, 'triangle', 440, 0.1);
    tell(say('rested'));
    openBook('team');
  } else pickUp(thing);
}

function pickUp(t) {
  take(game, t);
  const one = folk.get(t.key);
  if (one) burst('stars', '#ffe08a', one.f.group.position.clone().add(new THREE.Vector3(0, 0.6, 0)));
  meetFolk();
  sound(660, 0.16, 'triangle', 990, 0.14);
  const text = say('gave', { n: 1, gift: nameOf('gifts', t.id) });
  herald(text);
  tell(text);
  keep();
}

function leaveBy(side) {
  const to = ways(world.content, game.area, side, game);
  if (!to.length) {
    if (waitExit <= 0) {
      waitExit = 4;
      herald(say('roadEnds'));
      tell(say('roadEnds'));
    }
    return;
  }
  const go_ = id => {
    arrive(world.content, game, id, side);
    enter();
    keep();
    const name_ = nameOf('areas', id);
    herald(name_);
    tell(name_);
    const show_ = advance(world.content, game);
    if (show_.length) showAll(show_);
  };
  way = goal_ = null;
  if (to.length === 1) go_(to[0]);
  else showAll([{ do: 'ask', text: say('whichWay'), options: to.map(id => nameOf('areas', id)), act: n => go_(to[n]) }]);
}

// Reads out what a look at the screen would tell.
function tellAll() {
  if (wasPressed('info'))
    urge(
      layer === 'match'
        ? matchStands()
        : layer === 'book'
          ? sentences([say(`tab_${book.tab}`), ...readOut($('book').querySelector('.page'))], LANG)
          : layer
            ? sentences(readOut($(layer)), LANG)
            : standing(),
    );
}

// Keys while something lies over the land: a match, the book, a talk.
function playLayer(dt, act, right, down) {
  if (!$('mirror').inert) for (const id of ['hud', 'panel', 'mirror']) $(id).inert = true;
  const on = document.activeElement;
  const held_ = $(layer).contains(on);
  moving_ = false;
  if (layer === 'match') matchTicks(dt, act);
  if (layer && !$(layer).contains(document.activeElement)) aimLayer();
  if (right || down) steer(right, right ? 0 : down);
  if (act && held_ && on.isConnected) on.click();
  if (layer === 'match')
    for (let n = 0; n < 4; n++) if (wasPressed(`n${n + 1}`)) $('match').querySelector(`[data-move="${n}"]:not(:disabled)`)?.click();
  if (layer === 'book' && ['back', 'journal', 'team', 'packs', 'codes', 'places'].some(wasPressed)) leaveBook();
}

// A click on the land: to whatever stands there, or just there.
function clickLand() {
  if (wasClicked(0)) {
    const p = pickPlane(0);
    if (p) {
      const x = Math.round(p.x);
      const y = Math.round(p.z);
      const hit = things(world.content, game)
        .map(t => [Math.hypot(t.x - p.x, t.y - p.z), t])
        .sort((a, b) => a[0] - b[0])[0];
      if (hit && hit[0] < 1) goTo(hit[1]);
      else {
        way = route(world.content.areas.get(game.area), game, { x, y });
        goal_ = null;
      }
    }
  }
}

function update(dt) {
  game.time += dt;
  waitExit -= dt;
  const right = (wasPressed('right') ? 1 : 0) - (wasPressed('left') ? 1 : 0);
  const down = (wasPressed('down') ? 1 : 0) - (wasPressed('up') ? 1 : 0);
  const act = wasPressed('action');
  tellAll();
  if (layer) {
    playLayer(dt, act, right, down);
    return;
  }
  for (const tab of ['journal', 'team', 'packs', 'codes', 'places'])
    if (wasPressed(tab)) {
      openBook(tab);
      return;
    }
  if (_reading) {
    if (down || right) {
      spot_ += down || right;
      describe();
    }
  }
  let dx = 0;
  let dy = 0;
  if (!_reading) {
    dx = (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0);
    dy = (isHeld('down') ? 1 : 0) - (isHeld('up') ? 1 : 0);
  }
  if (dx || dy) way = goal_ = null;
  else if (way) {
    while (way.length && Math.hypot(way[0].x - game.x, way[0].y - game.y) < 0.08) {
      game.x = way[0].x;
      game.y = way[0].y;
      way.shift();
    }
    if (way.length) {
      dx = way[0].x - game.x;
      dy = way[0].y - game.y;
    } else {
      const t = goal_;
      way = goal_ = null;
      if (t?.key) interact(t);
      if (layer) return;
    }
  }
  const long = Math.hypot(dx, dy);
  moving_ = long > 0;
  if (moving_) {
    const step = Math.min(SPEED * dt, way ? long : 9) / long;
    back_ = dy < -0.5 * Math.abs(dx || 0.01) && dy < 0;
    if (Math.abs(dx) > 0.1) me_.face = Math.sign(dx);
    const side = walk(world.content, game, dx * step, dy * step);
    if (side && !way) {
      leaveBy(side);
      return;
    }
    if ((saveIn -= dt) < 0) keep();
  }
  const near = inReach(world.content, game);
  if (near?.kind === 'gifts' && near.far < 0.9) {
    pickUp(near);
    return;
  }
  if (act && near) {
    interact(near);
    return;
  }
  clickLand();
}

// ---- Choosing three, for matches with other people
function openPick(options, team = game.team, chosen = null) {
  const rival = options.rival && world.content.rivals.get(options.rival);
  const foes = options.foes ?? rival.team.map(f => ({ id: f.creature, level: f.level }));
  const picked = chosen ?? team.slice(0, IN_MATCH);
  const who = options.by ?? (rival ? nameOf('people', rival.person) : say('friend'));
  const line_ = one =>
    make(
      'span',
      { class: 'mon' },
      picture(portrait(world.content, one.id), 58),
      make(
        'span',
        {},
        make('b', { textContent: called(one) }),
        ` ${say('level', { n: one.level })}`,
        make('br'),
        ...typesOf(one.id).map(typeTag),
      ),
    );
  const draw_ = () => {
    $('pick').replaceChildren(
      make(
        'div',
        { class: 'box' },
        make('h2', { textContent: options.title ?? say('matchWith', { who }) }),
        options.hideFoes ? null : make('p', { textContent: say('theirTeam') }),
        options.hideFoes ? null : make('div', { class: 'mons' }, ...foes.map(line_)),
        make('p', { textContent: say('chooseThree') }),
        make(
          'div',
          { class: 'mons' },
          ...team.map(one => {
            const at = picked.indexOf(one);
            const b = make('button', {
              class: 'mon',
              pressed: at >= 0,
              onclick: () => {
                if (at >= 0) picked.splice(at, 1);
                else if (picked.length < IN_MATCH) picked.push(one);
                draw_();
                [...$('pick').querySelectorAll('button.mon')][team.indexOf(one)].focus();
              },
            });
            b.append(...line_(one).childNodes, make('i', { textContent: at >= 0 ? `${at + 1}` : '' }));
            return b;
          }),
        ),
        make(
          'div',
          { class: 'row' },
          make('button', {
            textContent: say('startMatch'),
            disabled: !picked.length,
            onclick: () => {
              document.activeElement.blur();
              options.go ? options.go(picked) : startRival(options, picked);
            },
          }),
          options.kind === 'rival'
            ? make('button', {
                textContent: say('later'),
                onclick: () => {
                  closeLayer();
                  nextShow();
                },
              })
            : null,
        ),
      ),
    );
  };
  draw_();
  openLayer('pick');
  const first = $('pick').querySelector('.row button');
  first?.focus();
  tell(
    sentences(
      [
        options.title ?? say('matchWith', { who }),
        options.hideFoes ? '' : say('theirTeam'),
        ...(options.hideFoes ? [] : foes.map(f => listed([called(f), say('level', { n: f.level })], LANG))),
      ],
      LANG,
    ),
  );
}

function startRival({ rival }, picked) {
  const rest_ = game.team.filter(one => !picked.includes(one));
  game.team = [...picked, ...rest_];
  const made = challenge(world.content, game, rival, roll);
  const n = picked.length;
  if (n < IN_MATCH) made.state.sides[0].team.length = Math.min(made.state.sides[0].team.length, n);
  const one = world.content.rivals.get(rival);
  startMatch(
    {
      kind: 'rival',
      rival,
      mind: skill() === 'normal' ? (one.mind ?? 'normal') : skill(),
      habits: one.habits ?? [],
      by: nameOf('people', one.person),
    },
    made,
    [picked, made.foes],
  );
}

// ---- A match on screen. bout.state is the truth; bout.seen is what has been shown of it so far.
let bout = null;
function startMatch(options, made, teams) {
  bout = {
    ...options,
    state: made.state,
    foes: made.foes,
    teams,
    list: [...made.events],
    wait: 0.2,
    seen: [null, null],
    figs: [null, null],
    picks: [null, null],
    who: 0,
    menu: null,
    line: '',
    sealed: null,
  };
  for (const i of [0, 1]) setOut(i, bout.state.sides[i].at);
  const name_ = called(teams[1][0]);
  bout.line = options.kind === 'wild' ? say('meets', { who: name_ }) : say('begins', { who: options.by ?? say('friend') });
  tell(bout.line);
  sound(294, 0.18, 'triangle', 440, 0.13);
  $('match').replaceChildren();
  openLayer('match');
  lookAt(true);
  drawMatch();
}

function setOut(i, at) {
  const fighter = bout.state.sides[i].team[at];
  const old = bout.figs[i];
  if (old) drop(old);
  const looks = find(world.content, 'creatures', fighter.creature).look;
  const fig = figure(portrait(world.content, fighter.creature), portrait(world.content, fighter.creature, true), i ? 2.5 : 2.9, looks.idle);
  fig.face = fig.faceNow = i ? -1 : 1;
  fig.group.position.copy(STAGE).add(i ? new THREE.Vector3(2.15, 0, -1.3) : new THREE.Vector3(-1.9, 0, 0.9));
  if (old) fig.hop = 1;
  bout.figs[i] = fig;
  bout.seen[i] = {
    at,
    creature: fighter.creature,
    types: fighter.types,
    level: fighter.level,
    max: fighter.max,
    hp: fighter.hp,
    breath: fighter.breath,
    status: fighter.status,
    shield: fighter.shield,
    charged: fighter.charged,
  };
}

const fighterName = i => {
  const name_ = called(bout.teams[i][bout.seen[i].at]);
  return i && called(bout.teams[0][bout.seen[0].at]) === name_ ? say('theirs', { who: name_ }) : name_;
};

function playEvent(event) {
  const i = event.side;
  const seen = bout.seen[i];
  const fig = bout.figs[i];
  const who = i === undefined ? fighterName(1) : fighterName(i);
  const at = fig?.group.position.clone().add(new THREE.Vector3(0, 1.1, 0.3));
  switch (event.type) {
    case 'move': {
      const { show: art, type } = find(world.content, 'moves', event.move);
      const t = type.split(':')[1];
      fig.lunge = 1;
      bout.art = art ?? { kind: 'stars', colour: HOURS[t][0] };
      sound(260 + DIAL.indexOf(t) * 60, 0.12, 'triangle', 180 + DIAL.indexOf(t) * 70, 0.14);
      return [say('ev_move', { who, move: nameOf('moves', event.move) }), 0.75];
    }
    case 'hurt':
      seen.hp = event.hp;
      fig.hit = fig.flash = 1;
      burst(bout.art?.kind ?? 'stars', bout.art?.colour ?? '#ffffff', at, event.strength === 'strong' ? 18 : 10);
      noise(0.1, event.strength === 'strong' ? 0.25 : 0.14, event.strength === 'weak' ? 700 : 1800);
      if (event.strength === 'strong') shake = 0.12;
      return [say(`hurt_${event.how === 'hit' ? event.strength : event.how}`, { who, n: event.amount }), 0.85];
    case 'heal':
      seen.hp = event.hp;
      burst('petals', '#a8f0b0', at, 9);
      sound(520, 0.2, 'triangle', 780, 0.1);
      return [say('ev_heal', { who, n: event.amount }), 0.7];
    case 'status':
      seen.status = event.status;
      sound(240, 0.2, 'triangle', 160, 0.12);
      return [say(`ev_${event.status}`, { who }), 0.9];
    case 'clear':
      seen.status = null;
      return [say('ev_clear', { who }), 0.5];
    case 'immune':
      return [say('ev_immune', { who }), 0.6];
    case 'breath':
      seen.breath = clamp(seen.breath + event.amount, 0, BREATH);
      return [say(event.amount > 0 ? 'ev_breathUp' : 'ev_breathDown', { who, n: Math.abs(event.amount) }), 0.6];
    case 'shield':
      seen.shield = true;
      burst('rings', '#ffffff', at, 8);
      return [say('ev_shield', { who }), 0.7];
    case 'charge':
      seen.charged = true;
      burst('rays', '#ffe08a', at, 12);
      return [say('ev_charge', { who }), 0.7];
    case 'trait':
      return [say('ev_trait', { who, trait: nameOf('traits', event.trait) }), 0.6];
    case 'leaves':
      return [say('ev_leaves', { who }), 0.5];
    case 'enters': {
      setOut(i, bout.enter?.[i] ?? seen.at);
      Object.assign(bout.seen[i], { status: null, shield: false, charged: false });
      if (bout.before) bout.seen[i].hp = bout.before[i][bout.seen[i].at];
      sound(392, 0.12, 'triangle', 523, 0.12);
      return [say('ev_enters', { who: fighterName(i) }), 0.8];
    }
    case 'rest':
      return [say('ev_rest', { who }), 0.6];
    case 'dozes':
      fig.doze = true;
      sound(300, 0.5, 'triangle', 120, 0.13);
      return [say('ev_dozes', { who }), 1.1];
    case 'gift':
      if (event.liked) {
        game.gifts[event.gift]--;
        bout.figs[1].hop = 1;
      }
      return [say(event.liked ? 'ev_giftYes' : 'ev_giftNo', { who, gift: nameOf('gifts', event.gift) }), 1];
    case 'trust':
      bout.trust = event.trust;
      if (event.amount > 0) {
        burst('stars', '#ffd36e', bout.figs[1].group.position.clone().add(new THREE.Vector3(0, 1.4, 0.3)), 7);
        sound(500 + event.trust * 3, 0.15, 'triangle', 600 + event.trust * 3, 0.1);
      }
      return event.amount
        ? [say(event.amount > 0 ? 'ev_trust' : 'ev_trustLost', { n: Math.abs(event.amount), why: say(`why_${event.why}`) }), 0.75]
        : null;
    default:
      return null;
  }
}

function matchTicks(dt, act) {
  if (!bout.list) return;
  bout.wait -= dt * (fast ? 50 : 1);
  if (act && bout.list.length) bout.wait = 0;
  while (bout.list && bout.wait <= 0) {
    const e = bout.list.shift();
    if (!e) {
      bout.list = null;
      const s = bout.state;
      for (const i of [0, 1]) {
        const f = active(s, i);
        Object.assign(bout.seen[i], { hp: f.hp, breath: f.breath, status: f.status, shield: f.shield, charged: f.charged });
      }
      if (s.wild) bout.trust = s.wild.trust;
      if (s.over) endMatch();
      else yourTurn();
      return;
    }
    const shown = playEvent(e);
    if (!shown) continue;
    [bout.line, bout.wait] = shown;
    if (calm()) bout.wait += 0.2;
    tell(bout.line);
    drawMatch();
  }
}

function yourTurn() {
  const now = bout.state;
  bout.menu = null;
  if (bout.kind === 'hotseat') {
    bout.who = choices(now, 0)[0] === null ? 1 : 0;
    bout.picks = [choices(now, 0)[0] === null ? null : undefined, choices(now, 1)[0] === null ? null : undefined];
    handOver(bout.who);
    return;
  }
  // The other side chooses first, before you do, and only from what it has seen.
  bout.sealed = decide(view(now, 1, roll), 1, bout.mind, roll, bout.habits);
  if (choices(now, 0)[0] === null) {
    go(null, bout.sealed);
    return;
  }
  bout.line = now.need[0] ? say('whoNext') : say('yourMove', { who: fighterName(0) });
  drawMatch();
  tell(bout.line);
}

function choose(c) {
  if (bout.list || !allowed(bout.state, bout.who, c)) return;
  if (bout.kind !== 'hotseat') {
    go(c, bout.sealed);
    return;
  }
  bout.picks[bout.who] = c;
  if (bout.who === 0 && bout.picks[1] === undefined) {
    handOver(1);
    return;
  }
  go(bout.picks[0], bout.picks[1]);
}

function handOver(i) {
  bout.who = i;
  const name_ = say('player', { n: i + 1 });
  $('turn').replaceChildren(
    make(
      'div',
      { class: 'box' },
      make('h2', { textContent: say('passTo', { who: name_ }) }),
      make('p', { textContent: say('passSays') }),
      make(
        'div',
        { class: 'row' },
        make('button', {
          textContent: say('ready'),
          onclick: () => {
            bout.line = say(bout.state.need[i] ? 'whoNext' : 'yourMove', { who: called(bout.teams[i][bout.seen[i].at]) });
            openLayer('match');
            drawMatch();
            tell(bout.line);
          },
        }),
      ),
    ),
  );
  openLayer('turn');
  tell(say('passTo', { who: name_ }));
}

function go(a, b) {
  const r = play(bout.state, a, b);
  bout.enter = [a, b].map(c => (c?.do === 'switch' ? c.to : null));
  bout.before = bout.state.sides.map(side => side.team.map(f => f.hp));
  bout.state = r.state;
  bout.list = r.events;
  bout.wait = 0;
  bout.menu = null;
  if (layer !== 'match') openLayer('match');
  drawMatch();
}

function endMatch() {
  const { winner, how } = bout.state.over;
  const foe = fighterName(1);
  const was = bout;
  let text;
  if (bout.kind === 'hotseat') text = winner === null ? say('draw') : say('wins', { who: say('player', { n: winner + 1 }) });
  else
    text =
      how === 'joined'
        ? say('joins', { who: foe })
        : how === 'gone'
          ? say('goneAway', { who: foe })
          : how === 'left'
            ? say('goodbye', { who: foe })
            : winner === 0
              ? say('youWin')
              : winner === null
                ? say('draw')
                : say(bout.kind === 'shadow' ? 'youLoseShadow' : 'youLose');
  const lines_ = [];
  let show_ = [];
  if (bout.kind === 'wild' || bout.kind === 'rival') {
    const r = settleMatch(world.content, game, bout.state, bout.foes, { thing: bout.thing ?? null, rival: bout.rival ?? null });
    show_ = r.show;
    log('info', 'match', { kind: bout.kind, how, winner, turns: bout.state.turn });
    for (const n of r.news) {
      const one = [...game.team, ...game.store].find(o => o.uid === n.uid);
      lines_.push(say('levelUp', { who: called(one), n: n.level }));
      for (const move of n.learned) lines_.push(say('learned', { who: called(one), move: nameOf('moves', move) }));
      if (n.grew) lines_.push(say('grew', { who: nameOf('creatures', n.id), into: nameOf('creatures', n.grew) }));
    }
    if (r.joined) {
      lines_.push(say(game.team.some(o => o.uid === r.joined.uid) ? 'inTeam' : 'inStore'));
      bout.figs[1].hop = 1;
    }
  } else log('info', 'match', { kind: bout.kind, how, winner, turns: bout.state.turn });
  if (winner === 0)
    for (const [f, s] of [
      [392, 0],
      [494, 0.12],
      [587, 0.24],
    ])
      setTimeout(() => sound(f, 0.25, 'triangle', f, 0.12), s * 1000);
  bout.line = text;
  bout.after = lines_;
  bout.menu = 'over';
  bout.leave = () => {
    for (const f of was.figs) drop(f);
    bout = null;
    closeLayer();
    if (was.kind === 'shadow' || was.kind === 'hotseat') {
      lookAt(true);
      openBook('codes');
      return;
    }
    meetFolk();
    lookAt(true);
    keep();
    showAll(show_);
  };
  drawMatch();
  tell(sentences([text, ...lines_], LANG));
}

function matchStands() {
  const side = i => {
    const s = bout.seen[i];
    return listed(
      [
        fighterName(i),
        say('level', { n: s.level }),
        s.types.map(typeWord).join(' / '),
        say('healthOf', { n: s.hp, max: s.max }),
        say('breathOf', { n: s.breath }),
        s.status && say(`status_${s.status}`),
        s.shield && say('shielded'),
        s.charged && say('charged'),
      ],
      LANG,
    );
  };
  return sentences([bout.line, side(0), side(1), bout.state.wild && say('trustOf', { n: bout.trust ?? bout.state.wild.trust })], LANG);
}

function effectText(e) {
  return e.do === 'status'
    ? say(e.to === 'foe' ? 'fx_status' : 'fx_selfStatus', { what: say(`status_${e.status}`) })
    : e.do === 'breath' || e.do === 'tire'
      ? say(`fx_${e.do}_${e.to ?? 'self'}${e.do === 'breath' && e.amount < 0 ? '_less' : ''}`, { n: Math.abs(e.amount) })
      : say(`fx_${e.do}`, { n: e.amount ?? 0 });
}

const moveText = move =>
  sentences(
    [move.power ? say('power', { n: move.power }) : '', move.priority ? say('goesFirst') : '', ...move.effects.map(effectText)],
    LANG,
  );
function drawMatch() {
  const now = bout.state;
  const mine = bout.who;
  const busy = !!bout.list || bout.menu === 'over';
  const note_ = make('p', { id: 'match-note', class: 'dim' });
  const keepAt = [...$('match').querySelectorAll('button')].indexOf(document.activeElement);
  const card = i => {
    const fighter = bout.seen[i];
    const box = make(
      'div',
      { class: `card side${i}` },
      make(
        'div',
        { class: 'top' },
        make('b', { textContent: called(bout.teams[i][fighter.at]) }),
        make('span', { textContent: say('level', { n: fighter.level }) }),
        ...fighter.types.map(typeTag),
      ),
      bar('hp', fighter.hp / fighter.max, say('healthOf', { n: fighter.hp, max: fighter.max })),
      make(
        'div',
        { class: 'breath', label: say('breathOf', { n: fighter.breath }) },
        ...Array.from({ length: BREATH }, (_, n) => make('i', { class: n < fighter.breath ? 'full' : '' })),
        make('span', { textContent: say('breathOf', { n: fighter.breath }) }),
      ),
      make(
        'div',
        { class: 'marks' },
        ...[fighter.status && say(`status_${fighter.status}`), fighter.shield && say('shielded'), fighter.charged && say('charged')]
          .filter(Boolean)
          .map(t => make('span', { class: 'mark', textContent: t })),
        make(
          'span',
          { class: 'bench', label: say('awakeOf', { n: awake(now, i) }) },
          ...now.sides[i].team.map(one => make('i', { class: one.hp ? 'full' : '' })),
        ),
      ),
    );
    box.firstChild.nextSibling.classList.add('health');
    return box;
  };
  const tell_ = text => ({
    onfocus: () => {
      note_.textContent = text;
    },
    onpointerenter: () => {
      note_.textContent = text;
    },
  });
  const buttons = [];
  if (bout.menu === 'over') buttons.push(make('div', { class: 'row' }, make('button', { textContent: say('goOn'), onclick: bout.leave })));
  else if (!busy) {
    const me = active(now, mine);
    const foe = active(now, 1 - mine);
    if (bout.menu === 'gift')
      buttons.push(
        make(
          'div',
          { class: 'grid' },
          ...Object.keys(game.gifts)
            .filter(id => count_(id) > 0 && find(world.content, 'gifts', id))
            .map(id =>
              make(
                'button',
                { onclick: () => choose({ do: 'gift', gift: id }), ...tell_(inWords(find(world.content, 'gifts', id).about)) },
                `${nameOf('gifts', id)} × ${count_(id)}`,
              ),
            ),
          make('button', {
            textContent: say('backWord'),
            onclick: () => {
              bout.menu = null;
              drawMatch();
              aimLayer();
            },
          }),
        ),
      );
    else {
      if (!now.need[mine])
        buttons.push(
          make(
            'div',
            { class: 'grid moves' },
            ...me.moves.map((move, n) => {
              const cost = costOf(me, move);
              const short = Math.max(0, cost - me.breath);
              const much = strength(multiplier(move.type, foe.types));
              const about = sentences(
                [moveText(move), short && short <= OVERREACH ? say('overreachBy', { n: Math.round(me.max * 0.08 * short) }) : ''],
                LANG,
              );
              const button = make(
                'button',
                {
                  disabled: !allowed(now, mine, { do: 'move', n }),
                  onclick: () => choose({ do: 'move', n }),
                  label: sentences(
                    [nameOf('moves', move.id), typeWord(move.type), say('costs', { n: cost }), move.power ? say(much) : '', about],
                    LANG,
                  ),
                  ...tell_(about),
                },
                make('span', { class: 'name' }, icon(move.type), nameOf('moves', move.id)),
                make(
                  'span',
                  { class: `small ${short ? 'short' : ''}` },
                  say('costs', { n: cost }),
                  move.power
                    ? make('em', { class: much, textContent: `${{ strong: '▲ ', even: '', weak: '▼ ' }[much]}${say(much)}` })
                    : null,
                ),
              );
              button.dataset.move = n;
              return button;
            }),
          ),
        );
      const bench = now.sides[mine].team.map((f, to) => ({ f, to })).filter(({ to }) => to !== now.sides[mine].at);
      const wild = now.wild && !now.need[0];
      buttons.push(
        make(
          'div',
          { class: 'grid' },
          ...bench.map(({ f: fighter, to }) =>
            make(
              'button',
              {
                disabled: !allowed(now, mine, { do: 'switch', to }),
                onclick: () => choose({ do: 'switch', to }),
                ...tell_(
                  listed(
                    [
                      say('healthOf', { n: fighter.hp, max: fighter.max }),
                      say('breathOf', { n: fighter.breath }),
                      fighter.types.map(typeWord).join(' / '),
                    ],
                    LANG,
                  ),
                ),
              },
              make(
                'span',
                { class: 'name' },
                ...fighter.types.map(t => icon(t, 20, true)),
                say('switchTo', { who: called(bout.teams[mine][to]) }),
              ),
              make('span', {
                class: 'small',
                textContent: fighter.hp ? say('healthOf', { n: fighter.hp, max: fighter.max }) : say('dozing'),
              }),
            ),
          ),
          now.need[mine]
            ? null
            : make('button', { textContent: say('rest'), onclick: () => choose({ do: 'rest' }), ...tell_(say('restSays')) }),
          wild
            ? make('button', {
                textContent: say('giveGift'),
                disabled: !Object.keys(game.gifts).some(id => count_(id) > 0 && find(world.content, 'gifts', id)),
                onclick: () => {
                  bout.menu = 'gift';
                  drawMatch();
                  aimLayer();
                },
                ...tell_(say('giftSays')),
              })
            : null,
          wild
            ? make('button', {
                class: now.wild.trust >= 100 ? 'ripe' : '',
                textContent: say('invite'),
                disabled: now.wild.trust < 100,
                onclick: () => choose({ do: 'invite' }),
                ...tell_(say('inviteSays')),
              })
            : null,
          wild
            ? make('button', { textContent: say('goodbyeWord'), onclick: () => choose({ do: 'leave' }), ...tell_(say('leaveSays')) })
            : null,
        ),
      );
      if (!now.need[mine]) {
        const [a, b] = [pace(me), pace(foe)];
        note_.textContent =
          a === b
            ? say('sameSpeed')
            : say('fasterIs', { who: a > b ? called(bout.teams[mine][bout.seen[mine].at]) : fighterName(1 - mine) });
      }
    }
  }
  const trust = now.wild
    ? make(
        'div',
        { class: 'trust' },
        bar('love', (bout.trust ?? now.wild.trust) / 100, say('trustOf', { n: bout.trust ?? now.wild.trust })),
        make('span', {
          class: 'dim',
          textContent: say('turnOf', { n: Math.min(WILD_TURNS, now.turn + (bout.list ? 0 : 1)), max: WILD_TURNS }),
        }),
      )
    : null;
  $('match').replaceChildren(
    make('div', { class: 'ends' }, card(0), dial(112, bout.seen[1 - mine].types), make('div', { class: 'foeside' }, card(1), trust)),
    make(
      'div',
      { class: 'box deck' },
      make('p', { class: 'line', textContent: bout.line }),
      ...(bout.menu === 'over' ? bout.after : []).map(textContent => make('p', { textContent })),
      ...buttons,
      busy ? null : note_,
    ),
  );
  if (!busy || bout.menu === 'over') {
    const all = reachable();
    if (state === 'playing')
      (all[keepAt] && bout.kept === bout.who && bout.menu === null ? all[keepAt] : all[0])?.focus({ preventScroll: true });
    bout.kept = bout.who;
  }
}

const bar = (kind, k, text) => {
  const b = make(
    'div',
    { class: `bar ${kind} ${kind === 'hp' && k < 0.25 ? 'low' : ''}` },
    make('i', { css: { width: `${clamp(k, 0, 1) * 100}%` } }),
    make('span', { textContent: text }),
  );
  return b;
};

// ---- Every picture
// Who speaks now, if they stand here: the one you talk with, or somebody of the story close by.
let talker = null;
const personNear = id => {
  const all = [...folk.values()].filter(one => one.thing.kind === 'people' && one.thing.id === id);
  const far = one => Math.hypot(one.thing.x - game.x, one.thing.y - game.y);
  return all.filter(one => far(one) < 7).sort((a, b) => far(a) - far(b))[0]?.f ?? null;
};

// The part of the window a text box leaves free: above it, or at its left, where there is more room for two people.
function freeRoom() {
  const box = $('talk').firstElementChild?.getBoundingClientRect();
  if (!box) return { x: 0, y: 0, w: innerWidth, h: innerHeight };
  const over = { x: 0, y: 0, w: innerWidth, h: box.top };
  const left = { x: 0, y: 0, w: box.left, h: innerHeight };
  const size = room => Math.min(room.w / 3.4, room.h / 2.6);
  return size(left) > size(over) ? left : over;
}

// The camera for a talk: near enough to fill the free part of the window with those who talk, and never nearer than is calm.
function talkView() {
  const at = me_.group.position;
  const other = talker?.group.position;
  const by = other && at.distanceTo(other) < 8 ? other : at;
  const room = freeRoom();
  const wide = Math.abs(at.x - by.x) + 2.4;
  const long = Math.abs(at.z - by.z);
  const k = 2 * Math.tan((camera.fov * Math.PI) / 360);
  const far =
    Math.max(6.6, (wide * innerHeight) / (k * room.w * 0.92), ((2.7 + long * 0.45) * innerHeight) / (k * room.h * 0.9)) + long / 2;
  const mid = [(at.x + by.x) / 2, 1.05, (at.z + by.z) / 2];
  return {
    at: [mid[0], mid[1] + far * 0.37, mid[2] + far * 0.93, ...mid],
    off: [0.5 - (room.x + room.w / 2) / innerWidth, 0.5 - (room.y + room.h / 2) / innerHeight],
  };
}

function lookAt(now = false, dt = 0) {
  const { at, off = [0, 0] } = ending
    ? ending.view()
    : layer === 'match' || bout
      ? { at: [STAGE.x, STAGE.y + 2.7, STAGE.z + 8.4, STAGE.x, 0.35 + (innerHeight < 500 ? -0.4 : 0), STAGE.z - 1] }
      : layer === 'talk'
        ? talkView()
        : { at: [game.x, VIEW.up, game.y + VIEW.back, game.x, 1.1, game.y - VIEW.ahead] };
  const k = now || calm() ? 1 : 1 - Math.exp(-(ending ? 2.6 : 7) * dt);
  const p = camera.position;
  p.set(p.x + (at[0] - p.x) * k, p.y + (at[1] - p.y) * k, p.z + (at[2] - p.z) * k);
  lookAt.to = (lookAt.to ?? new THREE.Vector3()).lerp(new THREE.Vector3(at[3], at[4], at[5]), k);
  camera.lookAt(lookAt.to);
  // The picture is moved, not the camera turned, to bring people out from behind a box.
  lookAt.off = (lookAt.off ?? [0, 0]).map((v, i) => v + (off[i] - v) * k);
  camera.setViewOffset(innerWidth, innerHeight, lookAt.off[0] * innerWidth, lookAt.off[1] * innerHeight, innerWidth, innerHeight);
  sun.target.position.set(lookAt.to.x, 0, lookAt.to.z);
  sun.target.updateMatrixWorld();
  sun.position.set(lookAt.to.x + sunAt.x, sunAt.y, lookAt.to.z + 5);
}

// You, and whoever you talk with or could talk to, are never hidden by what stands in front.
function seeThem(near, dt) {
  const one = layer === 'talk' ? talker : near && folk.get(near.key)?.f;
  const spot = f => f && { x: f.group.position.x, y: f.size * 0.45, z: f.group.position.z };
  const soon = calm() ? 1 : 1 - Math.exp(-9 * dt);
  for (const { f } of folk.values()) f.paper.material.userData.above.value = f === talker ? 99 : -9; // nobody opens to show you behind them while you talk
  if (ending) openFor([ending.spot], soon, 0.8);
  else openFor(bout ? [] : [spot(me_), spot(one)], soon);
}

let _told = 0;
let _shadowAt = '';
let reached;
function draw(dt) {
  const live = state === 'playing';
  const time = (clock_ += live || state === 'title' || state === 'ending' ? dt : 0);
  if (live && ending) enter();
  document.body.classList.toggle('playing', live);
  document.body.classList.toggle('inmatch', !!bout);
  if (!game) return;
  const face_ = menderPicture((back_ && moving_) || (back_ && !layer));
  me_.open = face_;
  // You step beside somebody to talk: the figure walks there, a little after the rules have put you there.
  const from = me_.group.position;
  const gap = Math.hypot(game.x - from.x, game.y - from.z);
  const stepping = layer === 'talk' && gap > 0.02 && gap < 4 && !calm();
  const part = stepping ? Math.min(1, (SPEED * dt) / gap) : 1;
  from.set(from.x + (game.x - from.x) * part, 0, from.z + (game.y - from.z) * part);
  animate(me_, time, dt, (moving_ && live) || stepping);
  behind_.material.map = me_.paper.material.map;
  for (const { f, thing } of folk.values()) {
    const far = Math.hypot(thing.x - game.x, thing.y - game.y);
    if (thing.kind !== 'gifts' && far < 5 && Math.abs(game.x - thing.x) > 0.3) f.face = Math.sign(game.x - thing.x);
    if (thing.kind === 'creatures' && !calm())
      f.group.position.set(thing.x + Math.sin(time * 0.5 + f.phase) * 0.3, 0, thing.y + Math.cos(time * 0.37 + f.phase) * 0.2);
    if (far < 22) animate(f, time, dt);
  }
  if (bout) for (const f of bout.figs) if (f) animate(f, time, dt);
  const near = live && !layer ? inReach(world.content, game) : null;
  seeThem(near, dt);
  lookAt(false, dt);
  moveBits(dt);
  moveWorld(time);
  if (ending) ending.draw();
  const mark = `${Math.round(lookAt.to.x)} ${Math.round(lookAt.to.z)} ${_turning.length}`;
  if (mark !== _shadowAt) {
    _shadowAt = mark;
    renderer.shadowMap.needsUpdate = true;
  }
  // The tip is also read out, once, as a person or a thing comes within reach.
  if (live && !layer) {
    const tip = near ? say(`do_${near.kind}`, { who: thingName(near) }) : say('tip');
    put_('tip', tip);
    $('tip').classList.toggle('near', !!near);
    if (near?.key !== reached) {
      reached = near?.key;
      if (near && !way) tell(tip);
    }
    if ((_told -= dt) < 0) {
      _told = 0.5;
      meetFolk();
      describe();
    }
  }
  music(layer === 'match' ? 220 : 196, [0, 2, 4, 7, 9], !!bout && bout.kind !== 'wild', live && saved_music());
}

const saved_music = () => comfort.music !== false;
function gameOptions(setting) {
  setting(say('optMusic'), [say('on'), say('off')], saved_music() ? 0 : 1, n => {
    comfort.music = n === 0;
    saved.set('comfort', comfort);
  });
}
