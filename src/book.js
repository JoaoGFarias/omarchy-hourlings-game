// The book: a page each for the journal, the team, packs, team codes and the places nearby.
const TABS = ['journal', 'team', 'packs', 'codes', 'places'];
const book = { tab: 'journal', page: null, uid: null, valley: true, told: null, dropping: null, code: '', other: null, draft: '' };
const act_ = (text, onclick, more = {}) => {
  const { first, ...rest } = more;
  const b = make('button', { textContent: text, onclick, ...rest });
  if (first) b.dataset.first = 'yes';
  return b;
};

const para = (textContent, cls = '') => make('p', { textContent, class: cls });
const head_ = textContent => make('h3', { textContent });
const packName = id => {
  const p = world.packs.find(one => one.id === id);
  return p && Object.keys(p.name).length ? inWords(p.name) : id;
};

function openBook(tab) {
  if (layer && layer !== 'book') return;
  Object.assign(book, { tab, page: null, uid: null, told: null, dropping: null });
  drawBook(true);
}

// again: keep the focus on the button that stands where the pressed one stood.
function drawBook(fresh = false) {
  const old = fresh ? -1 : reachable().indexOf(document.activeElement);
  const tabs = make(
    'div',
    { class: 'tabs' },
    ...TABS.map(tab =>
      act_(
        say(`tab_${tab}`),
        () => {
          Object.assign(book, { tab, page: null, uid: null, told: null, dropping: null });
          drawBook();
        },
        { pressed: book.tab === tab },
      ),
    ),
    act_(say('close_'), leaveBook, { class: 'shut' }),
  );
  const body = make(
    'div',
    { class: 'page' },
    book.told ? make('p', { class: `told ${book.told.bad ? 'bad' : ''}`, textContent: book.told.text }) : null,
    ...{ journal: journalPage, team: teamPage, packs: packsPage, codes: codesPage, places: placesPage }[book.tab]().flat().filter(Boolean),
  );
  $('book').replaceChildren(make('div', { class: 'box' }, tabs, body));
  if (layer !== 'book') openLayer('book');
  const all = reachable();
  (fresh ? tabs.querySelector('.on') : (all[Math.min(old, all.length - 1)] ?? tabs.querySelector('.on')))?.focus({ preventScroll: !fresh });
  if (fresh) tell(say(`tab_${book.tab}`));
}

const note_ = (text, bad = false) => {
  book.told = { text, bad };
  (bad ? urge : tell)(text);
};

// ---- Journal: the task, and every creature met. More is written down the better you know it.
function journalPage() {
  const all = [...world.content.creatures.values()];
  const known = all.filter(({ id }) => game.journal[id]);
  const out = [];
  if (book.page) {
    const one = find(world.content, 'creatures', book.page);
    const seen = game.journal[book.page];
    const trait = one.trait && find(world.content, 'traits', one.trait);
    const gift_ = one.gift && find(world.content, 'gifts', one.gift);
    const likes = one.likes.map(like => say(`like_${like.when}`, { type: like.type ? typeWord(like.type.split(':')[1]) : '' }));
    return [
      act_(
        say('backWord'),
        () => {
          book.page = null;
          drawBook();
        },
        { first: true },
      ),
      make(
        'div',
        { class: 'entry' },
        picture(portrait(world.content, one.id), 200),
        make(
          'div',
          {},
          make('h2', { textContent: inWords(one.name) }),
          make('p', {}, ...typesOf(one.id).map(typeTag)),
          para(inWords(one.about)),
          trait && para(sentences([`${inWords(trait.name)}: ${inWords(trait.about)}`], LANG)),
          seen.met >= 2 || seen.joined ? para(say('likesAre', { what: listed(likes, LANG) })) : para(say('likesUnknown'), 'dim'),
          gift_ && (seen.met >= 2 || seen.joined > 0) && para(say('lovesGift', { gift: inWords(gift_.name) })),
          para(say('metOf', { met: seen.met, joined: seen.joined }), 'dim'),
        ),
      ),
    ];
  }
  for (const one of goals(world.content, game))
    out.push(
      make('div', { class: 'task' }, make('h3', { textContent: inWords(one.name) }), para(one.done ? say('taskDone') : inWords(one.text))),
    );
  out.push(
    para(say('knownOf', { n: known.length, max: all.length }), 'dim'),
    make(
      'div',
      { class: 'grid cards' },
      ...known.map(one => {
        const b = act_('', () => {
          book.page = one.id;
          drawBook();
          aimLayer();
        });
        b.append(
          picture(portrait(world.content, one.id), 88),
          make('b', { textContent: inWords(one.name) }),
          make('span', {}, ...typesOf(one.id).map(type => icon(type, 20, true))),
          make('small', {
            textContent: game.journal[one.id].joined || [...game.team, ...game.store].some(o => o.id === one.id) ? say('withYou') : '',
          }),
        );
        return b;
      }),
    ),
  );
  const wheel = dial(150);
  wheel.removeAttribute('role');
  wheel.removeAttribute('aria-label');
  wheel.setAttribute('aria-hidden', 'true'); // the words are beside it
  out.push(make('div', { class: 'rule' }, wheel, make('div', {}, para(say('dialRule')), para(DIAL.map(typeWord).join(' → '), 'dim'))));
  return out;
}

// ---- Team
function teamPage() {
  const one = [...game.team, ...game.store].find(o => o.uid === book.uid);
  if (one) return creaturePage(one);
  const card = (owned, more) =>
    make(
      'div',
      { class: 'member' },
      picture(portrait(world.content, owned.id), 80),
      make(
        'div',
        {},
        make('b', { textContent: called(owned) }),
        make('span', { textContent: ` ${say('level', { n: owned.level })} ` }),
        ...typesOf(owned.id).map(type => icon(type, 20, true)),
        make('br'),
        make('small', {
          class: 'dim',
          textContent: owned.level < LEVEL_CAP ? say('xpOf', { n: owned.xp, max: needed(owned.level) }) : say('fullLevel'),
        }),
      ),
      make(
        'div',
        { class: 'row' },
        act_(
          say('look'),
          () => {
            book.uid = owned.uid;
            drawBook();
            aimLayer();
          },
          { label: `${say('look')}: ${called(owned)}` },
        ),
        ...more,
      ),
    );
  const move_ = (o, to, text) =>
    act_(
      text,
      () => {
        place(game, o.uid, to);
        keep();
        drawBook();
      },
      { label: `${text}: ${called(o)}` },
    );
  return [
    para(say('teamSays'), 'dim'),
    ...game.team.map((o, i) =>
      card(o, [i ? move_(o, i - 1, say('earlier')) : null, game.team.length > 1 ? move_(o, null, say('toStore')) : null]),
    ),
    game.store.length ? head_(say('store')) : null,
    ...game.store.map(o =>
      card(o, [move_(o, game.team.length < TEAM ? game.team.length : TEAM - 1, game.team.length < TEAM ? say('toTeam') : say('swapLast'))]),
    ),
    game.asleep.length
      ? para(say('asleepOf', { n: game.asleep.length, what: listed([...new Set(game.asleep.map(o => o.id.split(':')[0]))], LANG) }), 'dim')
      : null,
    head_(say('giftsWord')),
    para(
      Object.entries(game.gifts)
        .filter(([id, n]) => n > 0 && find(world.content, 'gifts', id))
        .map(([id, n]) => `${nameOf('gifts', id)} × ${n}`)
        .join(' · ') || say('noGifts'),
    ),
  ];
}

function creaturePage(one) {
  const match = !book.valley;
  const last = forMatch(world.content, one);
  const id = match ? last.id : one.id;
  const level = match ? MATCH_LEVEL : one.level;
  const list_ = match ? last.moves : one.moves;
  const fighter = fighterOf(world.content, match ? last : one);
  const open_ = TRAINS_AT.filter(at => one.level >= at).length;
  const name_ = make('input', { value: one.nick, maxLength: 12, label: say('nickname'), placeholder: nameOf('creatures', one.id) });
  const known = learnable(world.content, id, level);
  name_.onchange = () => {
    one.nick = cleanNick(name_.value);
    keep();
    drawBook();
  };
  return [
    act_(
      say('backWord'),
      () => {
        book.uid = null;
        drawBook();
      },
      { first: true },
    ),
    make(
      'div',
      { class: 'entry' },
      picture(portrait(world.content, id), 170),
      make(
        'div',
        {},
        make('h2', { textContent: called(one) }),
        make('p', {}, ...typesOf(id).map(typeTag)),
        para(say('statsAre', { hp: fighter.max, might: fighter.might, guard: fighter.guard, speed: fighter.speed })),
        make('label', {}, `${say('nickname')} `, name_),
      ),
    ),
    make(
      'div',
      { class: 'row' },
      act_(
        say('movesValley'),
        () => {
          book.valley = true;
          drawBook();
        },
        { pressed: book.valley },
      ),
      act_(
        say('movesMatch', { n: MATCH_LEVEL }),
        () => {
          book.valley = false;
          drawBook();
        },
        { pressed: match },
      ),
    ),
    para(say('movesSays', { n: list_.length }), 'dim'),
    make(
      'div',
      { class: 'grid moves' },
      ...known.map(id_ => {
        const move = find(world.content, 'moves', id_);
        const type = move.type.split(':')[1];
        const on = list_.includes(id_);
        const button = act_(
          '',
          () => {
            if (match) one.match = [...list_];
            if (!toggleMove(world.content, one, id_, match ? one.match : one.moves, level, id))
              note_(say(on ? 'oneMove' : 'fourMoves'), true);
            else book.told = null;
            keep();
            drawBook();
          },
          { pressed: on },
        );
        button.append(
          make('span', { class: 'name' }, icon(type), inWords(move.name)),
          make('span', {
            class: 'small',
            textContent: sentences([say('costs', { n: move.breath }), moveText({ ...move, power: move.power ?? 0 })], LANG),
          }),
        );
        return button;
      }),
    ),
    head_(say('training')),
    para(say('trainingSays', { n: open_ }), 'dim'),
    ...TRAINS_AT.map((at, n) =>
      make(
        'div',
        { class: 'row' },
        make('span', { textContent: say('trainAt', { n: at }) }),
        ...TRAINED.map(stat =>
          act_(
            say(`stat_${stat}`),
            () => {
              one.training[n] = stat;
              keep();
              drawBook();
            },
            { pressed: one.training[n] === stat, disabled: n > one.training.length || n >= open_ },
          ),
        ),
      ),
    ),
  ];
}

// ---- Packs
const problem = e => {
  const text = say(`bad_${e.key}`, e.gaps ?? {});
  return `${e.path ? `${e.path}: ` : ''}${text}${e.hint ? ` ${say('didYouMean', { hint: e.hint })}` : ''}`;
};

function changePacks(files, off, said) {
  if (!keepPacks(files, off)) note_(say('packsFull'), true);
  else {
    note_(said);
    layer = 'book';
    for (const id of LAYERS) $(id).hidden = id !== 'book';
    openLayer('book');
  }
  drawBook();
}

function addFile(text) {
  const { pack, errors } = readPack(text);
  const id = pack?.id;
  if (errors.length) {
    book.told = { text: say('packBad', { n: errors.length }), bad: true };
    book.errors = errors.slice(0, 12).map(problem);
    urge(sentences([book.told.text, ...book.errors.slice(0, 3)], LANG));
    drawBook();
    return;
  }
  if (id === 'base') {
    book.errors = null;
    note_(say('packBase'), true);
    drawBook();
    return;
  }
  const at = world.files.findIndex(file => readPack(file).pack?.id === id);
  const files = at < 0 ? [...world.files, text] : world.files.with(at, text);
  const off = world.off.filter(one => one !== id);
  const tried = loadPacks([BASE_PACK, ...files], off).packs.find(p => p.id === id);
  if (tried.state === 'broken') {
    book.errors = tried.errors.slice(0, 12).map(problem);
    note_(say('packBad', { n: tried.errors.length }), true);
    drawBook();
    return;
  }
  book.errors = null;
  book.draft = '';
  changePacks(files, off, say(at < 0 ? 'packAdded' : 'packReplaced', { name: inWords(pack.name) }));
}

function packsPage() {
  const file = make('input', { type: 'file', accept: '.json,application/json', label: say('packFile'), class: 'away' });
  const paste = make('textarea', { value: book.draft, rows: 3, label: say('packPaste'), placeholder: say('packPaste'), spellcheck: false });
  file.tabIndex = -1;
  file.onchange = async () => {
    const [one] = file.files;
    if (!one) return;
    if (one.size > LIMITS.bytes) {
      note_(say('bad_tooBig', { n: 1 }), true);
      drawBook();
      return;
    }
    addFile(await one.text());
  };
  paste.oninput = () => {
    book.draft = paste.value;
  };
  const row = (pack, i) => {
    const off = world.off.includes(pack.id);
    const mine = i > 0 && pack.id;
    const asleep = sleepers(game, pack.id);
    const needs = world.packs.filter(q => q !== pack && q.pack?.requires?.[pack.id] && i > 0 && q.state === 'on').map(q => packName(q.id));
    const sure = (kind, act) => () => {
      if (book.dropping !== `${kind} ${pack.id}` && (asleep || needs.length || kind === 'drop')) {
        book.dropping = `${kind} ${pack.id}`;
        note_(
          sentences(
            [
              asleep ? say('willSleep', { n: asleep }) : '',
              needs.length ? say('willStop', { what: listed(needs, LANG) }) : '',
              say('pressAgain'),
            ],
            LANG,
          ),
        );
        drawBook();
      } else {
        book.dropping = null;
        act();
      }
    };
    const at = i - 1;
    const swap = () => {
      const files = [...world.files];
      [files[at - 1], files[at]] = [files[at], files[at - 1]];
      return files;
    };
    return make(
      'div',
      { class: 'pack' },
      make(
        'div',
        {},
        make('b', { textContent: Object.keys(pack.name).length ? inWords(pack.name) : pack.id || say('packFile') }),
        make('span', {
          class: 'dim',
          textContent: ` ${pack.id} ${pack.version} · ${say(`pack_${pack.state}`)} · ${say(`affects_${pack.affects}`)}`,
        }),
        pack.pack?.about ? para(inWords(pack.pack.about)) : null,
        ...pack.errors.slice(0, 5).map(e => para(problem(e), 'bad')),
        ...pack.warnings.slice(0, 3).map(e => para(problem(e), 'dim')),
      ),
      i === 0
        ? null
        : make(
            'div',
            { class: 'row' },
            mine
              ? act_(
                  say(off ? 'switchOn' : 'switchOff'),
                  off
                    ? () =>
                        changePacks(
                          world.files,
                          world.off.filter(id => id !== pack.id),
                          say('packOn', { name: packName(pack.id) }),
                        )
                    : sure('off', () => changePacks(world.files, [...world.off, pack.id], say('packOff', { name: packName(pack.id) }))),
                  { label: `${say(off ? 'switchOn' : 'switchOff')}: ${packName(pack.id)}` },
                )
              : null,
            i > 1
              ? act_(say('earlier'), () => changePacks(swap(), world.off, say('packMoved')), {
                  label: `${say('earlier')}: ${packName(pack.id)}`,
                })
              : null,
            act_(
              say('remove'),
              sure('drop', () =>
                changePacks(
                  world.files.filter((_, n) => n !== at),
                  world.off.filter(id => id !== pack.id),
                  say('packGone', { name: packName(pack.id) }),
                ),
              ),
              { label: `${say('remove')}: ${packName(pack.id)}` },
            ),
          ),
    );
  };
  return [
    para(say('packsSay'), 'dim'),
    ...(book.told?.bad && book.errors
      ? [make('ul', { class: 'bad' }, ...book.errors.map(textContent => make('li', { textContent })))]
      : []),
    ...world.packs.map(row),
    ...world.clashes
      .slice(0, 5)
      .map(c => para(say('clash', { first: packName(c.first), last: packName(c.last), what: `${c.target} ${c.path}` }), 'dim')),
    head_(say('addPack')),
    make(
      'div',
      { class: 'row' },
      act_(say('packFile'), () => file.click()),
      file,
    ),
    paste,
    make(
      'div',
      { class: 'row' },
      act_(say('packRead'), () => {
        if (book.draft.trim()) addFile(book.draft);
      }),
    ),
  ];
}

// ---- Team codes, shadow matches and two at one computer
function codesPage() {
  const code = encodeTeam(world.content, world.packs, game.team);
  const mine = make('textarea', { value: code, readOnly: true, rows: 2, label: say('yourCode'), spellcheck: false });
  const theirs = make('textarea', { value: book.code, rows: 2, label: say('theirCode'), placeholder: say('theirCode'), spellcheck: false });
  mine.onfocus = () => mine.select();
  theirs.oninput = () => {
    book.code = theirs.value;
  };
  const read_ = () => {
    const r = decodeTeam(world.content, world.packs, book.code);
    if (r.error) {
      book.other = null;
      note_(say(r.error.key, r.error.gaps), true);
    } else {
      book.other = r.team;
      note_(say('codeGood', { n: r.team.length }));
    }
    drawBook();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      note_(say('copied'));
      drawBook();
    } catch {
      mine.focus();
      mine.select();
      note_(say('copyYourself'));
      $('book')
        .querySelector('.page')
        .prepend(para(say('copyYourself'), 'told'));
    }
  };
  const file_ = () => {
    const a = make('a', { href: URL.createObjectURL(new Blob([code], { type: 'text/plain' })), download: 'hourlings-team.txt' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return [
    head_(say('yourCode')),
    para(say('codeSays', { n: MATCH_LEVEL }), 'dim'),
    mine,
    make('div', { class: 'row' }, act_(say('copy'), copy), act_(say('saveFile'), file_)),
    head_(say('theirCode')),
    theirs,
    make('div', { class: 'row' }, act_(say('readCode'), read_)),
    book.other
      ? make(
          'div',
          { class: 'mons' },
          ...book.other.map(one =>
            make('span', { class: 'mon' }, picture(portrait(world.content, one.id), 58), make('b', { textContent: called(one) })),
          ),
        )
      : null,
    book.other
      ? make(
          'div',
          { class: 'row' },
          act_(say('shadow'), () => friendly('shadow')),
          act_(say('hotseat'), () => friendly('hotseat')),
        )
      : null,
    book.other ? para(say('shadowSays'), 'dim') : null,
    make(
      'div',
      { class: 'row' },
      act_(say('hotseatOwn'), () => {
        book.other = game.team.map(one => forMatch(world.content, one));
        friendly('hotseat');
      }),
    ),
    para(say('honest'), 'dim'),
  ];
}

function friendly(kind) {
  const mine = game.team.map(one => forMatch(world.content, one));
  const other = book.other;
  const fight = (a, b) => {
    const made = beginMatch({ teams: [a, b].map(team => team.map(one => fighterOf(world.content, one))), seed: roll(2 ** 32) });
    startMatch(
      { kind, by: kind === 'shadow' ? say('shadowTeam') : say('player', { n: 2 }), mind: skill(), habits: [] },
      { ...made, foes: b },
      [a, b],
    );
  };
  closeLayer();
  if (kind === 'shadow') {
    openPick(
      { kind, foes: other, title: say('shadow'), go: picked => fight(picked, [...other].sort(() => random() - 0.5).slice(0, IN_MATCH)) },
      mine,
    );
    return;
  }
  openPick(
    {
      kind,
      foes: other,
      title: say('picks', { who: say('player', { n: 1 }) }),
      go: first =>
        openPick(
          { kind, foes: mine, title: say('picks', { who: say('player', { n: 2 }) }), hideFoes: true, go: second => fight(first, second) },
          other,
        ),
    },
    mine,
  );
}

const placesPage = () => {
  const near = nearby(world.content, game);
  return [para(say('placesSay'), 'dim'), make('div', { class: 'list' }, ...near.map(t => act_(whereIs(t), () => goTo(t))))];
};
