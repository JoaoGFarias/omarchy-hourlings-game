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
  // A word with somebody, which moves no quest on.
  talkTo: who => {
    queue.length = 0;
    standBy(who);
    me_.group.position.set(game.x, 0, game.y);
    showAll([{ do: 'say', by: who.id, text: 'Two hundred and six seeds in a box. '.repeat(5) }]);
  },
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
  get ending() {
    return ending;
  },
  // How much of you, and of whoever you talk with, is seen: the figure alone against the figure in the land, in pixels that
  // no box covers.
  sight(other = false) {
    draw(1); // whatever opens has the time to
    lookAt(true);
    draw(0);
    const fig = other ? talker : me_;
    const [w, h] = [320, Math.round((320 * innerHeight) / innerWidth)];
    const target = new THREE.WebGLRenderTarget(w, h);
    const pixels = new Uint8Array(w * h * 4);
    const box = layer === 'talk' ? $('talk').firstElementChild.getBoundingClientRect() : null;
    const was = fig.paper.material;
    const plain = new THREE.MeshBasicMaterial({ map: was.map, alphaTest: 0.45, side: THREE.DoubleSide, fog: false });
    plain.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb = vec3(1.0, 0.0, 1.0);',
      );
    };
    const count = clip => {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
      renderer.setRenderTarget(null);
      let n = 0;
      for (let i = 0; i < w * h; i++) {
        if (pixels[i * 4] < 120 || pixels[i * 4 + 2] < 120 || pixels[i * 4 + 1] > 40) continue;
        const x = ((i % w) * innerWidth) / w;
        const y = ((h - 1 - Math.floor(i / w)) * innerHeight) / h;
        if (!clip || x < clip.left || x > clip.right || y < clip.top || y > clip.bottom) n++;
      }
      return n;
    };
    const hide = list => {
      const shown = list.filter(one => one.visible);
      for (const one of shown) one.visible = false;
      return shown;
    };
    fig.paper.material = plain;
    const hidden = hide([..._mists, ...fig.paper.children]);
    const seen = count(box);
    hidden.push(...hide(scene.children.filter(one => one !== fig.group && !one.isLight)));
    const all = count(null);
    for (const one of hidden) one.visible = true;
    fig.paper.material = was;
    plain.dispose();
    target.dispose();
    return all ? seen / all : null; // null: nothing was drawn this time, as scripts/browser.sh does with THRIFT
  },
  open: () => {
    const area = world.content.areas.get(game.area);
    return area.map.flatMap((row, y) => [...row].flatMap((char, x) => (isOpen(area.legend[char]) ? [[x, y]] : [])));
  },
  end: (quest = 'base:one_notch') => {
    closeLayer();
    finished = quest;
    queue.length = 0;
    nextShow();
  },
};
