window.T = {
  arriveAt: id => {
    arrive(world.content, game, id);
    enter();
  },
  tick(n) {
    fast = true;
    for (let i = 0; i < n && state === 'playing'; i++) update(1 / 120);
  },
  get g() {
    return game;
  },
  get m() {
    return bout;
  },
  get world() {
    return world;
  },
  get layer() {
    return layer;
  },
  get state() {
    return state;
  },
  busy: false,
  mine: () => {
    while (layer === 'talk' && !$('talk').querySelector('.ask')) $('talk').querySelector('button').click();
    return !layer;
  },
  show,
  calm,
  name: NAME,
  words: WORDS[LANG],
  things: () => things(world.content, game),
  meet: t => interact(t),
  book: openBook,
  close: closeLayer,
  showAll,
  readOut,
  code: () => encodeTeam(world.content, world.packs, game.team),
  goto: (area, x, y, flags = []) => {
    Object.assign(game, { area, x, y });
    game.flags.push(...flags);
    enter();
  },
  end: () => {
    closeLayer();
    finished = 'base:one_notch';
    queue.length = 0;
    nextShow();
  },
};
