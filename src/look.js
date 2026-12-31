// Draws creatures and people from their recipes in the packs, on a flat canvas. One recipe serves the valley, the
// match, the journal and the packs screen. Everything faces right. The ground is at y = 0, up is negative, and a
// usual creature is about 150 high.
const TAU = Math.PI * 2;
const mixed = (a, b, k) => blend(a, b, k);
function smooth(pen, points) {
  // a soft closed line through the middles of the points
  const n = points.length;
  const mid = (i, j) => [(points[i][0] + points[j][0]) / 2, (points[i][1] + points[j][1]) / 2];
  pen.beginPath();
  pen.moveTo(...mid(n - 1, 0));
  for (let i = 0; i < n; i++) pen.quadraticCurveTo(...points[i], ...mid(i, (i + 1) % n));
  pen.closePath();
}

const oval = (pen, x, y, w, h, turn = 0) => {
  pen.beginPath();
  pen.ellipse(x, y, Math.max(0.1, w), Math.max(0.1, h), turn, 0, TAU);
};

const poly = (pen, points) => {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.closePath();
};

const within = (pen, x, y, turn, size, act) => {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(size, size);
  act();
  pen.restore();
};

// Where each body plan keeps its parts. head: [x, y, radius]. back and tail carry what grows there.
const FRAMES = {
  blob: {
    head: [4, -52, 44],
    back: [-8, -88],
    tail: [-42, -26],
    throat: [30, -26],
    far: [],
    near: [],
    body: [
      [-50, -10],
      [-52, -60],
      [-30, -98],
      [12, -104],
      [48, -76],
      [54, -20],
      [30, 0],
      [-28, 0],
    ],
  },
  quadruped: {
    head: [44, -80, 30],
    back: [-16, -76],
    tail: [-58, -52],
    throat: [36, -46],
    far: [
      [-30, -24],
      [30, -24],
    ],
    near: [
      [-42, -26],
      [18, -26],
    ],
    body: [
      [-62, -34],
      [-58, -70],
      [-20, -82],
      [26, -78],
      [48, -54],
      [40, -24],
      [0, -16],
      [-44, -18],
    ],
  },
  biped: {
    head: [10, -112, 32],
    back: [-14, -84],
    tail: [-44, -24],
    throat: [16, -78],
    far: [[14, -16]],
    near: [[-18, -16]],
    body: [
      [-46, -26],
      [-46, -66],
      [-24, -98],
      [20, -98],
      [44, -66],
      [46, -28],
      [20, -8],
      [-22, -8],
    ],
  },
  bird: {
    head: [18, -104, 30],
    back: [-20, -70],
    tail: [-46, -42],
    throat: [26, -66],
    far: [[10, -14]],
    near: [[-8, -14]],
    body: [
      [-50, -34],
      [-46, -66],
      [-14, -96],
      [28, -96],
      [42, -62],
      [34, -28],
      [6, -14],
      [-30, -18],
    ],
  },
  serpent: { head: [34, -108, 28], back: [-22, -60], tail: [-56, -20], throat: [32, -78], far: [], near: [], body: null },
  fish: {
    head: [30, -66, 34],
    back: [-6, -98],
    tail: [-56, -62],
    throat: [34, -40],
    far: [],
    near: [],
    body: [
      [-56, -60],
      [-30, -92],
      [16, -100],
      [58, -76],
      [58, -50],
      [16, -28],
      [-30, -38],
    ],
  },
  insect: {
    head: [44, -62, 25],
    back: [-18, -70],
    tail: [-58, -40],
    throat: [30, -44],
    far: [
      [-28, -18],
      [0, -18],
      [26, -18],
    ],
    near: [
      [-40, -20],
      [-12, -20],
      [14, -20],
    ],
    body: [
      [-60, -30],
      [-56, -64],
      [-20, -76],
      [22, -66],
      [34, -42],
      [20, -20],
      [-36, -16],
    ],
  },
  floater: {
    head: [6, -92, 34],
    back: [-4, -80],
    tail: [-22, -44],
    throat: [12, -58],
    far: [],
    near: [],
    body: [
      [-28, -56],
      [-30, -90],
      [0, -112],
      [30, -92],
      [30, -58],
      [10, -30],
      [-8, -30],
    ],
  },
};

const LIMB = { quadruped: [11, 26], biped: [13, 18], bird: [5, 16], insect: [5, 22] };

function drawCreature(pen, look, { shut = false } = {}) {
  const [main, second, pale, accent = second, extra = accent] = look.palette;
  const shades = [main, second, pale, accent, extra];
  const ink = mixed(main, '#1c1230', 0.62);
  const frame = FRAMES[look.plan];
  const { w = 1, h = 1, round = 0.6 } = look.body ?? {};
  const pattern = look.pattern ?? { kind: 'none' };
  const at = (x, y) => [x * w, y * h];
  const [hx, hy] = at(...frame.head);
  const r = frame.head[2] * (0.86 + 0.14 * Math.max(w, h));
  const parts = kind => look.parts.filter(p => p.kind === kind);
  const dress = { pen, main, second, pale, accent, ink, shades, shut };
  const line = (width = 5, color = ink) => {
    pen.lineWidth = width;
    pen.strokeStyle = color;
    pen.lineJoin = pen.lineCap = 'round';
    pen.stroke();
  };
  const fill = color => {
    pen.fillStyle = color;
    pen.fill();
  };
  dress.line = line;
  dress.fill = fill;
  dress.tint = (p, usual) => (p.colour === undefined ? usual : (shades[p.colour] ?? usual));
  const each = (kind, x, y, act, usual = 1) => {
    for (const p of parts(kind)) within(pen, x, y, 0, (p.size ?? 1) * usual, () => act(p));
  };
  const limb = ([x, y], color) => {
    const [wide, long] = LIMB[look.plan];
    const [lx, ly] = at(x, y);
    pen.beginPath();
    pen.roundRect(lx - wide * w, ly - 8, wide * 2 * w, Math.max(6, -ly + 8), wide * w);
    fill(color);
    line(4.5);
    if (parts('mark').some(m => m.shape === 'socks')) {
      pen.save();
      pen.beginPath();
      pen.rect(lx - 40, -long * 0.42, 80, 40);
      pen.clip();
      pen.beginPath();
      pen.roundRect(lx - wide * w, ly - 8, wide * 2 * w, Math.max(6, -ly + 8), wide * w);
      fill(shades[parts('mark').find(m => m.shape === 'socks').colour ?? 2] ?? pale);
      line(4.5);
      pen.restore();
    }
    if (look.plan === 'bird') {
      pen.beginPath();
      pen.moveTo(lx - 7, -1);
      pen.lineTo(lx + 11, -1);
      line(6, mixed(accent, ink, 0.3));
    }
  };
  pen.save();
  if (look.plan === 'floater') pen.translate(0, -16);
  for (const spot of frame.far) limb(spot, mixed(main, ink, 0.34));
  each('tail', ...at(...frame.tail), p => TAILS[p.shape](dress, dress.tint(p, second)));
  each('wings', ...at(-6, frame.back[1] + 6), p => {
    if (['square', 'shawl', 'fin'].includes(p.shape)) return;
    within(pen, 26 / (p.size ?? 1), -4, 0.5, 0.86, () => WINGS[p.shape](dress, mixed(dress.tint(p, second), ink, 0.28)));
  });
  each('wings', hx, hy + 18, p => {
    if (['square', 'shawl', 'fin'].includes(p.shape)) WINGS[p.shape](dress, dress.tint(p, second));
  });
  each('fin', ...at(frame.back[0], frame.back[1] + 6), p => FINS[p.shape](dress, dress.tint(p, second)));
  // The body, with its pattern kept inside it.
  const bodyPath = () =>
    smooth(
      pen,
      frame.body.map(([x, y]) => {
        const cx = x > 0 ? 1 : -1;
        return at(x + cx * round * 5, y);
      }),
    );
  if (frame.body) {
    bodyPath();
    fill(main);
    pen.save();
    bodyPath();
    pen.clip();
    const [bx, by] = at(12, -26);
    if (look.plan !== 'floater') {
      oval(pen, bx, by, 34 * w, 24 * h);
      fill(mixed(pale, main, 0.15));
    }
    paintPattern(dress, pattern, w, h);
    const g = pen.createLinearGradient(0, -110 * h, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,.26)');
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(30,10,50,.2)');
    pen.fillStyle = g;
    pen.fillRect(-150, -220, 300, 260);
    pen.restore();
    bodyPath();
    line();
  } else coil(dress, w, h, pattern);
  each(
    'shell',
    ...at(frame.back[0], frame.back[1] + 8),
    p => SHELLS[p.shape](dress, dress.tint(p, second)),
    look.plan === 'biped' ? 1.05 : 1,
  );
  for (const spot of frame.near) limb(spot, main);
  if (look.plan === 'biped')
    for (const x of [-36, 38]) {
      oval(pen, x * w, -58 * h, 9, 20, x < 0 ? 0.5 : -0.5);
      fill(main);
      line(4.5);
    }
  each('wings', ...at(-10, frame.back[1] + 10), p => {
    if (!['square', 'shawl', 'fin'].includes(p.shape)) WINGS[p.shape](dress, dress.tint(p, second));
  });
  each('ears', hx, hy, p => EARS[p.shape](dress, dress.tint(p, main), r / (p.size ?? 1)));
  if (look.plan !== 'blob' && look.plan !== 'fish') {
    oval(pen, hx, hy, r * (1 + round * 0.06), r * 0.94);
    fill(main);
    pen.save();
    oval(pen, hx, hy, r, r * 0.94);
    pen.clip();
    oval(pen, hx - r * 0.2, hy - r * 0.7, r * 0.9, r * 0.6);
    fill('rgba(255,255,255,.18)');
    for (const p of parts('mark'))
      if (p.shape === 'mask') {
        oval(pen, hx + r * 0.3, hy + r * 0.1, r * 0.95, r * 0.5);
        fill(pale);
      }
    pen.restore();
    oval(pen, hx, hy, r * (1 + round * 0.06), r * 0.94);
    line();
  }
  each('throat', ...at(...frame.throat), p => THROATS[p.shape](dress, dress.tint(p, accent)));
  each('snout', hx + r * 0.62, hy + r * 0.3, p => SNOUTS[p.shape](dress, dress.tint(p, accent)));
  for (const mark of parts('mark'))
    if (mark.shape === 'cheeks')
      for (const k of [-0.42, 0.62]) {
        oval(pen, hx + r * k, hy + r * 0.38, r * 0.17, r * 0.11);
        fill(dress.tint(mark, accent));
      }
    else if (mark.shape === 'star')
      within(pen, hx + r * 0.2, hy - r * 0.55, 0, 0.5, () => {
        star(pen, 0, 0, 14);
        fill(dress.tint(mark, accent));
      });
    else if (mark.shape === 'drops')
      for (const k of [-0.5, -0.2, 0.1]) {
        oval(pen, hx + r * k, hy + r * 0.5, 2.6, 4.5);
        fill(dress.tint(mark, accent));
      }
    else if (mark.shape === 'belly') {
      oval(pen, ...at(12, -34), 22 * w, 18 * h);
      fill(dress.tint(mark, pale));
    }
  for (const p of parts('eyes')) face(dress, p, hx, hy, r);
  each('top', hx, hy - r * 0.72, p => TOPS[p.shape](dress, dress.tint(p, second), r / (p.size ?? 1)));
  pen.restore();
}

function star(pen, x, y, r) {
  poly(
    pen,
    Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * TAU - TAU / 4;
      const k = i % 2 ? r * 0.45 : r;
      return [x + Math.cos(a) * k, y + Math.sin(a) * k];
    }),
  );
}

function paintPattern({ pen, shades, second, ink }, { kind, colour = 1, amount = 0.4 }, w, h) {
  const color = shades[colour] ?? second;
  const count = Math.round(4 + amount * 14);
  pen.fillStyle = pen.strokeStyle = color;
  pen.lineCap = 'round';
  const spot = i => {
    const a = i * 2.39996;
    const k = Math.sqrt((i + 0.6) / count);
    return [Math.cos(a) * 52 * k * w - 6, (-56 + Math.sin(a) * 42 * k) * h];
  };
  if (kind === 'spots')
    for (let i = 0; i < count; i++) {
      oval(pen, ...spot(i), 4 + (i % 3) * 2, 4 + (i % 3) * 1.6);
      pen.fill();
    }
  if (kind === 'stars')
    for (let i = 0; i < count; i++) {
      star(pen, ...spot(i), 6 + (i % 3));
      pen.fill();
    }
  if (kind === 'petals')
    for (let i = 0; i < count; i++)
      within(pen, ...spot(i), i, 1, () => {
        oval(pen, 0, 0, 3.4, 8);
        pen.fill();
      });
  if (kind === 'rings') {
    pen.lineWidth = 3 + amount * 6;
    for (let i = 1; i < 5; i++) {
      oval(pen, -30 * w, -60 * h, i * 17, i * 17);
      pen.stroke();
    }
  }
  if (kind === 'stripes') {
    pen.lineWidth = 4 + amount * 8;
    for (let i = -3; i < 5; i++) {
      pen.beginPath();
      pen.moveTo(i * 21 - 12, -118 * h);
      pen.quadraticCurveTo(i * 21 + 6, -88 * h, i * 21 - 6, -62 * h);
      pen.stroke();
    }
  }
  if (kind === 'checks') {
    const s = 13;
    for (let i = -7; i < 7; i++)
      for (let j = -10; j < 1; j++)
        if ((i + j) & 1) {
          pen.globalAlpha = 0.3 + amount * 0.5;
          pen.fillRect(i * s, j * s, s, s);
        }
    pen.globalAlpha = 1;
  }
  if (kind === 'cracks')
    for (const [glow, wide] of [
      [0.4, 9],
      [1, 3.4],
    ]) {
      pen.globalAlpha = glow;
      pen.lineWidth = wide;
      for (const [x, y, k] of [
        [-34, -84, 1],
        [22, -92, -1],
        [-8, -48, 1],
        [34, -48, -1],
        [-38, -36, 1],
      ]) {
        pen.beginPath();
        pen.moveTo(x * w, y * h);
        pen.lineTo((x + 8 * k) * w, (y + 11) * h);
        pen.lineTo((x + 1 * k) * w, (y + 19) * h);
        pen.lineTo((x + 11 * k) * w, (y + 31) * h);
        pen.stroke();
      }
      pen.globalAlpha = 1;
    }
  pen.strokeStyle = ink;
}

// A long body: circles strung along a curve, drawn as one thick line with an edge.
function coil({ pen, main, pale, ink, shades, second }, w, h, pattern) {
  const way = Array.from({ length: 60 }, (_, i) => {
    const k = i / 59;
    return [
      (-50 + 100 * k - Math.sin(k * Math.PI * 2.1) * 30 + (k > 0.8 ? (k - 0.8) * -40 : 0)) * w,
      (-15 - 62 * Math.max(0, Math.sin(k * Math.PI * 1.5 - 0.5)) * k - (k > 0.62 ? (k - 0.62) * 170 : 0)) * h,
      8 + 14 * Math.sin((Math.min(1, k * 1.7) * Math.PI) / 2),
    ];
  });
  for (const [grow, color] of [
    [4, ink],
    [0, main],
  ])
    for (const [x, y, r] of way) {
      oval(pen, x, y, r + grow - 1.5, r + grow - 1.5);
      pen.fillStyle = color;
      pen.fill();
    }
  way.forEach(([x, y, r], i) => {
    if (pattern.kind !== 'none' && i % 9 < 4 && i > 3) {
      oval(pen, x, y - r * 0.12, r * 0.34, r * 0.72);
      pen.globalAlpha = 0.35 + (pattern.amount ?? 0.4) * 0.6;
      pen.fillStyle = shades[pattern.colour ?? 1] ?? second;
      pen.fill();
      pen.globalAlpha = 1;
    }
  });
  for (const [x, y, r] of way) {
    oval(pen, x - r * 0.2, y - r * 0.55, r * 0.5, r * 0.2);
    pen.fillStyle = 'rgba(255,255,255,.1)';
    pen.fill();
  }
  for (const [x, y, r] of way.slice(40)) {
    oval(pen, x + r * 0.45, y, r * 0.32, r * 0.5);
    pen.fillStyle = mixed(pale, main, 0.3);
    pen.fill();
  }
}

function face({ pen, ink, shades, accent, line, fill, shut }, p, x, y, r) {
  const size = ((p.size ?? 1) * r) / 30;
  const glow = shades[p.colour] ?? '#ffffff';
  const dark = '#231a38';
  for (const side of [-1, 1]) {
    const ex = x + (side < 0 ? -7 : 15) * size * 0.95;
    const ey = y + 1 * size;
    const big = side < 0 ? 0.9 : 1;
    if (shut) {
      pen.beginPath();
      pen.arc(ex, ey - 2 * size, 6.5 * size, 0.15 * Math.PI, 0.85 * Math.PI);
      line(3.6, dark);
      continue;
    }
    if (p.shape === 'dot') {
      oval(pen, ex, ey, 4 * size, 5 * size);
      fill(dark);
      continue;
    }
    const wide = { round: 10.5, bright: 8.5, keen: 8.5, sleepy: 9, glow: 8.5 }[p.shape] * size * big;
    const high = { round: 10.5, bright: 11, keen: 8.5, sleepy: 9, glow: 9.5 }[p.shape] * size * big;
    oval(pen, ex, ey, wide, high);
    fill(['round', 'glow'].includes(p.shape) ? glow : '#ffffff');
    line(3, dark);
    oval(
      pen,
      ex + 1.6 * size,
      ey + 1.2 * size,
      (p.shape === 'round' ? 4.8 : 5.2) * size,
      (p.shape === 'glow' ? 7 : 6.6) * size * (p.shape === 'round' ? 0.82 : 1),
    );
    fill(dark);
    oval(pen, ex + 3.6 * size, ey - 2.2 * size, 2 * size, 2.3 * size);
    fill('#ffffff');
    if (p.shape === 'sleepy' || p.shape === 'keen') {
      pen.save();
      oval(pen, ex, ey, wide + 1, high + 1);
      pen.clip();
      pen.beginPath();
      if (p.shape === 'sleepy') pen.rect(ex - 20 * size, ey - 20 * size, 40 * size, 18.5 * size);
      else {
        pen.moveTo(ex - 14 * size, ey - 14 * size);
        pen.lineTo(ex + 14 * size, ey - 14 * size);
        pen.lineTo(ex + 14 * size, ey - (side < 0 ? 2 : 8) * size);
        pen.lineTo(ex - 14 * size, ey - (side < 0 ? 8 : 2) * size);
        pen.closePath();
      }
      fill(mixed(shades[0], ink, 0.22));
      line(3, dark);
      pen.restore();
    }
  }
}

const EARS = {
  long: ({ pen, line, fill, pale, main }, color, r) => {
    for (const [x, t] of [
      [-0.45, -0.42],
      [0.15, -0.08],
    ])
      within(pen, x * r, -r * 0.7, t, 1, () => {
        oval(pen, 0, -26, 9, 31);
        fill(x < 0 ? mixed(color, main, 0.2) : color);
        line(4.5);
        oval(pen, 1, -24, 4, 21);
        fill(pale);
      });
  },
  round: ({ pen, line, fill, pale }, color, r) => {
    for (const x of [-0.72, 0.6]) {
      oval(pen, x * r, -r * 0.72, 13, 13);
      fill(color);
      line(4.5);
      oval(pen, x * r, -r * 0.7, 6, 6);
      fill(pale);
    }
  },
  point: ({ pen, line, fill, pale }, color, r) => {
    for (const x of [-0.6, 0.45]) {
      poly(pen, [
        [x * r - 12, -r * 0.55],
        [x * r - 5, -r * 0.6 - 34],
        [x * r + 13, -r * 0.7],
      ]);
      fill(color);
      line(4.5);
      poly(pen, [
        [x * r - 5, -r * 0.66],
        [x * r - 3, -r * 0.6 - 22],
        [x * r + 6, -r * 0.74],
      ]);
      fill(pale);
    }
  },
  reed: ({ pen, line, fill, accent }, color, r) => {
    for (const [x, t, l] of [
      [-0.4, -0.45, 40],
      [-0.05, -0.12, 52],
      [0.3, 0.2, 38],
    ])
      within(pen, x * r, -r * 0.75, t, 1, () => {
        pen.beginPath();
        pen.moveTo(0, 4);
        pen.lineTo(0, -l);
        line(4.5, color);
        pen.beginPath();
        pen.roundRect(-5, -l - 12, 10, 22, 5);
        fill(accent);
        line(3.5);
      });
  },
  leaf: ({ pen, line, fill }, color, r) => {
    for (const [x, t] of [
      [-0.5, -0.7],
      [0.35, 0.45],
    ])
      within(pen, x * r, -r * 0.7, t, 1, () => {
        smooth(pen, [
          [0, 4],
          [-14, -16],
          [0, -46],
          [14, -16],
        ]);
        fill(color);
        line(4.5);
        pen.beginPath();
        pen.moveTo(0, 0);
        pen.lineTo(0, -28);
        line(2.5);
      });
  },
  tuft: ({ pen, line, fill }, color, r) => {
    for (const x of [-0.6, 0.5]) {
      poly(pen, [
        [x * r - 9, -r * 0.6],
        [x * r - 12, -r * 0.6 - 24],
        [x * r - 1, -r * 0.6 - 12],
        [x * r + 6, -r * 0.6 - 26],
        [x * r + 10, -r * 0.6],
      ]);
      fill(color);
      line(4.5);
    }
  },
};

const SNOUTS = {
  beak: ({ pen, line, fill }, color) => {
    poly(pen, [
      [-6, -9],
      [24, 0],
      [-6, 8],
    ]);
    fill(color);
    line(4);
    pen.beginPath();
    pen.moveTo(-5, 0);
    pen.lineTo(12, 0.5);
    line(2.5);
  },
  bill: ({ pen, line, fill }, color) => {
    poly(pen, [
      [-6, -6],
      [44, 2],
      [-6, 7],
    ]);
    fill(color);
    line(4);
  },
  muzzle: ({ pen, line, fill, ink, pale }, color) => {
    oval(pen, 6, 4, 17, 13);
    fill(color === pale ? pale : mixed(color, pale, 0.5));
    line(4);
    oval(pen, 15, -3, 5.5, 4);
    fill(ink);
    pen.beginPath();
    pen.arc(8, 6, 6, 0.1 * Math.PI, 0.75 * Math.PI);
    line(2.8);
  },
  button: ({ pen, line, fill, ink }, color) => {
    oval(pen, 6, 1, 5.5, 4.2);
    fill(color);
    line(3);
    pen.beginPath();
    pen.arc(2, 6, 5, 0.1 * Math.PI, 0.8 * Math.PI);
    line(2.8, ink);
  },
  long: ({ pen, line, fill, ink }, color) => {
    pen.beginPath();
    pen.roundRect(-8, -9, 42, 18, 9);
    fill(color);
    line(4);
    oval(pen, 30, -4, 4, 3);
    fill(ink);
  },
  fangs: ({ pen, line, fill }) => {
    pen.beginPath();
    pen.arc(-3, 2, 11, 0.05 * Math.PI, 0.9 * Math.PI);
    line(3.4);
    for (const x of [-8, 3]) {
      poly(pen, [
        [x, 12],
        [x + 6, 12],
        [x + 3, 20],
      ]);
      fill('#ffffff');
      line(2);
    }
  },
};

const TAILS = {
  stub: ({ pen, line, fill }, color) => {
    oval(pen, -6, 0, 13, 12);
    fill(color);
    line(4.5);
  },
  puff: ({ pen, line, fill }, color) => {
    for (const [x, y, r] of [
      [-20, -12, 13],
      [-12, -28, 11],
      [-28, -30, 9],
      [-4, -8, 12],
    ]) {
      oval(pen, x, y, r + 2, r + 2);
      fill(color);
      line(4.5);
    }
    for (const [x, y, r] of [
      [-20, -12, 13],
      [-12, -28, 11],
      [-28, -30, 9],
      [-4, -8, 12],
    ]) {
      oval(pen, x, y, r, r);
      fill(color);
    }
  },
  curl: ({ pen, line }, color) => {
    for (const [wide, tone] of [
      [15, null],
      [7, color],
    ]) {
      pen.beginPath();
      pen.moveTo(6, 0);
      pen.bezierCurveTo(-40, 6, -44, -46, -14, -40);
      pen.bezierCurveTo(4, -36, -4, -16, -16, -22);
      tone ? line(wide, tone) : line(wide);
    }
  },
  leaf: ({ pen, line, fill }, color) => {
    for (const t of [-1.1, -0.72, -0.34])
      within(pen, 6, 2, t - 0.75, 1, () => {
        smooth(pen, [
          [4, 0],
          [-10, -22],
          [0, -58],
          [12, -22],
        ]);
        fill(color);
        line(4.5);
      });
  },
  fan: ({ pen, line, fill, pale }, color) => {
    for (let i = 0; i < 5; i++)
      within(pen, 8, 2, -2.35 + i * 0.32, 1, () => {
        oval(pen, 0, -30, 9, 28);
        fill(i % 2 ? pale : color);
        line(4);
      });
  },
  wisp: ({ pen, line, fill }, color) => {
    smooth(pen, [
      [8, -8],
      [-20, -22],
      [-44, -8],
      [-50, 28],
      [-32, 14],
      [-24, 34],
      [-10, 10],
      [8, 8],
    ]);
    fill(color);
    line(4.5);
  },
  arms: ({ pen, line, fill, second, accent }, color) => {
    for (let i = 0; i < 8; i++)
      within(pen, 26 + (i - 3.5) * 7, -4, (3.5 - i) * 0.3, 1, () => {
        smooth(pen, [
          [-6, 0],
          [-5, 30],
          [0, 48 + (i % 3) * 7],
          [5, 30],
          [6, 0],
        ]);
        fill(i % 2 ? color : accent);
        line(4);
        pen.beginPath();
        pen.moveTo(-6, 26);
        pen.lineTo(6, 26);
        line(3, second);
      });
  },
};

const WINGS = {
  small: ({ pen, line, fill }, color) => {
    smooth(pen, [
      [14, -10],
      [-14, -14],
      [-28, 18],
      [-12, 36],
      [10, 22],
    ]);
    fill(color);
    line(4.5);
  },
  leaf: ({ pen, line, fill, ink }, color) => {
    within(pen, 6, 0, -0.35, 1, () => {
      smooth(pen, [
        [14, -8],
        [-20, -22],
        [-62, 4],
        [-30, 22],
        [8, 14],
      ]);
      fill(color);
      line(4.5);
      pen.beginPath();
      pen.moveTo(6, 2);
      pen.quadraticCurveTo(-20, -4, -42, 4);
      line(2.6, mixed(color, ink, 0.5));
    });
  },
  feather: ({ pen, line, fill }, color) => {
    for (const [k, t] of [
      [1, -0.1],
      [0.88, -0.42],
      [0.72, -0.76],
    ])
      within(pen, 10, 2, t, k, () => {
        smooth(pen, [
          [8, -8],
          [-30, -16],
          [-64, 8],
          [-26, 18],
          [6, 12],
        ]);
        fill(color);
        line(4.5);
      });
  },
  square: ({ pen, line, fill, accent, pale }, color) => cloth(pen, line, fill, color, accent, pale, 60, 50, 0),
  shawl: ({ pen, line, fill, accent, pale }, color) => cloth(pen, line, fill, color, accent, pale, 62, 62, 9),
  fin: ({ pen, line, fill }, color) => {
    for (const s of [-1, 1]) {
      poly(pen, [
        [s * 20, -8],
        [s * 62, -30],
        [s * 56, 10],
        [s * 24, 16],
      ]);
      fill(color);
      line(4.5);
    }
  },
};

// Two square wings, like a folded cloth: checks, a hem, and a fringe if it has one.
function cloth(pen, line, fill, color, hem, pale, wide, high, fringe) {
  for (const s of [-1, 1]) {
    const shape = [
      [s * 8, -20],
      [s * (wide - 4), -high * 0.62],
      [s * wide, high * 0.36],
      [s * 10, high * 0.56],
    ];
    if (fringe)
      for (let i = 0; i < 7; i++) {
        const x = s * (14 + (i * (wide - 18)) / 6);
        const y = high * (0.56 - i * 0.033);
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + s * 2, y + fringe + 6);
        line(4, hem);
      }
    poly(pen, shape);
    fill(color);
    pen.save();
    pen.clip();
    pen.fillStyle = pale;
    pen.globalAlpha = 0.55;
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 8; j++) if ((i + j) % 2) pen.fillRect(s > 0 ? 8 + i * 11 : -19 - i * 11, -46 + j * 11, 11, 11);
    pen.globalAlpha = 1;
    poly(pen, shape);
    line(15, hem);
    pen.restore();
    poly(pen, shape);
    line(4.5);
    pen.beginPath();
    pen.moveTo(s * 10, -14);
    pen.lineTo(s * wide * 0.94, high * 0.3);
    line(2.4);
  }
}

const pillar = ({ pen, line, fill, ink }, color) => {
  poly(pen, [
    [-22, 8],
    [-17, -74],
    [17, -74],
    [22, 8],
  ]);
  fill(color);
  pen.save();
  pen.clip();
  for (const x of [-9, 4]) {
    pen.fillStyle = 'rgba(40,20,60,.14)';
    pen.fillRect(x, -90, 5, 100);
  }
  pen.fillStyle = 'rgba(255,255,255,.3)';
  pen.fillRect(-22, -90, 9, 100);
  pen.restore();
  poly(pen, [
    [-22, 8],
    [-17, -74],
    [17, -74],
    [22, 8],
  ]);
  line();
  for (const y of [-78, 6]) {
    pen.beginPath();
    pen.roundRect(-26, y - 6, 52, 13, 4);
    fill(mixed(color, '#ffffff', 0.2));
    line(4.5);
  }
  pen.beginPath();
  pen.moveTo(-6, -52);
  pen.lineTo(2, -40);
  pen.lineTo(-3, -28);
  line(3, mixed(color, ink, 0.5));
};

const bowl = ({ pen, line, fill, pale }, color, water = '#bff4f6') => {
  pen.beginPath();
  pen.moveTo(-42, -16);
  pen.bezierCurveTo(-38, 26, 34, 26, 40, -16);
  pen.closePath();
  fill(color);
  pen.save();
  pen.clip();
  pen.strokeStyle = mixed(color, '#ffffff', 0.4);
  pen.lineWidth = 4;
  for (const y of [-2, 9]) {
    pen.beginPath();
    pen.moveTo(-50, y);
    pen.quadraticCurveTo(0, y + 12, 50, y);
    pen.stroke();
  }
  pen.restore();
  pen.beginPath();
  pen.moveTo(-42, -16);
  pen.bezierCurveTo(-38, 26, 34, 26, 40, -16);
  line();
  oval(pen, -1, -16, 42, 11);
  fill(mixed(color, pale, 0.4));
  line(4.5);
  oval(pen, -1, -15, 34, 7.4);
  fill(water);
  oval(pen, -12, -17, 11, 2.4);
  fill('#ffffff');
};

const SHELLS = {
  bowl: bowl_ => {
    bowl(bowl_, bowl_.second);
    for (const [x, y] of [
      [8, -34],
      [-14, -42],
    ]) {
      smooth(bowl_.pen, [
        [x, y - 11],
        [x + 5, y],
        [x, y + 6],
        [x - 5, y],
      ]);
      bowl_.fill('#c9f7f8');
      bowl_.line(3);
    }
  },
  fountain: dress => {
    const { pen, line } = dress;
    bowl(dress, dress.second);
    for (const [x, k] of [
      [-30, 1],
      [-15, 1.25],
      [15, 1.25],
      [30, 1],
    ])
      for (const [wide, tone] of [
        [8, null],
        [4.4, '#d8fbfb'],
      ]) {
        pen.beginPath();
        pen.moveTo(0, -20);
        pen.bezierCurveTo(x * 0.1, -66 * k, x, -62 * k, x, -18);
        tone ? line(wide, tone) : line(wide);
      }
    within(pen, 0, -52, 0, 0.42, () => bowl(dress, mixed(dress.second, '#ffffff', 0.25)));
  },
  pillar: d => pillar(d, d.second),
  orchard: dress => {
    const { pen, line, fill, accent, main } = dress;
    pillar(dress, dress.second);
    for (const [x, y, r] of [
      [-22, -92, 20],
      [22, -92, 20],
      [0, -108, 25],
    ]) {
      oval(pen, x, y, r, r * 0.9);
      fill(main);
      line();
    }
    for (const [x, y, r] of [
      [-20, -92, 17],
      [20, -92, 17],
      [0, -106, 22],
    ]) {
      oval(pen, x, y, r, r * 0.85);
      fill(mixed(main, '#ffffff', 0.08));
    }
    for (const [x, y] of [
      [-24, -88],
      [-6, -100],
      [12, -114],
      [24, -90],
      [4, -84],
    ]) {
      oval(pen, x, y, 5.6, 5.6);
      fill(accent);
      line(2.6);
    }
  },
  pot: ({ pen, line, fill, accent, ink }, color) => {
    const s = [
      [-31, 4],
      [-29, -28],
      [-17, -36],
      [17, -36],
      [31, -28],
      [34, 4],
      [22, 44],
      [-20, 44],
    ];
    within(pen, 14, 14, 0, 0.92, () => {
      smooth(pen, s);
      fill(color);
      pen.save();
      pen.clip();
      const g = pen.createRadialGradient(2, 14, 4, 2, 14, 40);
      g.addColorStop(0, accent);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      pen.fillStyle = g;
      pen.globalAlpha = 0.75;
      pen.fillRect(-60, -60, 120, 120);
      pen.restore();
      smooth(pen, s);
      line();
      pen.beginPath();
      pen.roundRect(-24, -40, 48, 12, 5);
      fill(mixed(color, '#ffffff', 0.18));
      line(4.5);
      for (const w of [6, 2.6]) {
        pen.beginPath();
        pen.moveTo(-8, -16);
        pen.lineTo(2, 0);
        pen.lineTo(-5, 10);
        pen.lineTo(7, 28);
        line(w, w > 5 ? accent : '#fff3c4');
      }
    });
    oval(pen, 0, 0, 0.1, 0.1);
    fill(ink);
  },
  kiln: ({ pen, line, fill, accent, ink }, color) => {
    within(pen, 14, 14, 0, 1, () => {
      smooth(pen, [
        [-44, 40],
        [-42, -14],
        [-24, -44],
        [24, -44],
        [44, -14],
        [46, 40],
      ]);
      fill(color);
      pen.save();
      pen.clip();
      pen.strokeStyle = mixed(color, '#ffffff', 0.24);
      pen.lineWidth = 2.6;
      for (let j = 0; j < 7; j++) {
        pen.beginPath();
        pen.moveTo(-50, -38 + j * 12);
        pen.lineTo(50, -38 + j * 12);
        for (let i = -4; i < 5; i++) {
          pen.moveTo(i * 15 + (j % 2) * 7, -38 + j * 12);
          pen.lineTo(i * 15 + (j % 2) * 7, -26 + j * 12);
        }
        pen.stroke();
      }
      pen.restore();
      smooth(pen, [
        [-44, 40],
        [-42, -14],
        [-24, -44],
        [24, -44],
        [44, -14],
        [46, 40],
      ]);
      line();
      pen.beginPath();
      pen.moveTo(-17, 32);
      pen.lineTo(-17, 6);
      pen.arc(0, 6, 17, Math.PI, 0);
      pen.lineTo(17, 32);
      pen.closePath();
      fill(accent);
      line();
      smooth(pen, [
        [-9, 30],
        [-8, 12],
        [0, -4],
        [8, 12],
        [9, 30],
      ]);
      fill('#fff0b0');
    });
    oval(pen, 0, 0, 0.1, 0.1);
    fill(ink);
  },
};

const FINS = {
  dial: ({ pen, line, fill, ink, pale }, color) => {
    pen.beginPath();
    pen.arc(0, 2, 37, Math.PI, 0);
    pen.closePath();
    fill(color);
    line();
    for (let i = 1; i < 6; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      pen.beginPath();
      pen.moveTo(Math.cos(a) * 27, 2 + Math.sin(a) * 27);
      pen.lineTo(Math.cos(a) * 33, 2 + Math.sin(a) * 33);
      line(3.6, pale);
    }
    poly(pen, [
      [-3, 0],
      [16, -24],
      [6, 0],
    ]);
    fill(ink);
  },
  grand: ({ pen, line, fill, ink, pale, accent }, color) => {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + ((i + 0.5) / 7) * Math.PI;
      poly(pen, [
        [Math.cos(a - 0.17) * 34, Math.sin(a - 0.17) * 34],
        [Math.cos(a) * 58, Math.sin(a) * 58],
        [Math.cos(a + 0.17) * 34, Math.sin(a + 0.17) * 34],
      ]);
      fill(pale);
      line(4);
    }
    pen.beginPath();
    pen.arc(0, 2, 40, Math.PI, 0);
    pen.closePath();
    fill(color);
    line();
    for (let i = 1; i < 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI;
      pen.beginPath();
      pen.moveTo(Math.cos(a) * (i % 2 ? 32 : 26), 2 + Math.sin(a) * (i % 2 ? 32 : 26));
      pen.lineTo(Math.cos(a) * 36, 2 + Math.sin(a) * 36);
      line(3.4, pale);
    }
    poly(pen, [
      [-4, 0],
      [0, -32],
      [5, 0],
    ]);
    fill(accent);
    line(3, ink);
  },
  sail: ({ pen, line, fill }, color) => {
    smooth(pen, [
      [-34, 4],
      [-22, -44],
      [6, -58],
      [32, 4],
    ]);
    fill(color);
    line();
  },
  spikes: ({ pen, line, fill }, color) => {
    for (const x of [-30, -10, 10]) {
      poly(pen, [
        [x, 4],
        [x + 8, -30],
        [x + 18, 4],
      ]);
      fill(color);
      line(4.5);
    }
  },
  mane: ({ pen, line, fill }, color) => {
    smooth(pen, [
      [-20, 4],
      [-10, -34],
      [22, -56],
      [44, -40],
      [30, -10],
      [10, 6],
    ]);
    fill(color);
    line(4.5);
  },
  reeds: ({ pen, line, fill, accent }, color) => {
    for (const [x, l] of [
      [-20, 36],
      [-4, 50],
      [12, 40],
    ]) {
      pen.beginPath();
      pen.moveTo(x, 4);
      pen.lineTo(x - 4, -l);
      line(4.5, color);
      pen.beginPath();
      pen.roundRect(x - 9, -l - 12, 10, 20, 5);
      fill(accent);
      line(3);
    }
  },
};

const bellShape = ({ pen, line, fill, pale }, color, y = 0) => {
  pen.beginPath();
  pen.moveTo(-6, y - 14);
  pen.bezierCurveTo(-10, y + 6, -16, y + 12, -21, y + 20);
  pen.quadraticCurveTo(-10, y + 14, -7, y + 22);
  pen.quadraticCurveTo(0, y + 14, 7, y + 22);
  pen.quadraticCurveTo(10, y + 14, 21, y + 20);
  pen.bezierCurveTo(16, y + 12, 10, y + 6, 6, y - 14);
  pen.closePath();
  fill(color);
  line(4.5);
  oval(pen, 0, y + 24, 4.5, 5.5);
  fill(pale);
  line(3);
};

const THROATS = {
  bell: d => within(d.pen, 6, 2, -0.35, 1, () => bellShape(d, d.accent)),
  peal: d => {
    for (const [x, y, k, t] of [
      [-20, 2, 0.62, 0.35],
      [26, 0, 0.62, -0.5],
      [4, 6, 0.95, -0.1],
    ])
      within(d.pen, x, y, t, k, () => bellShape(d, k > 0.8 ? d.accent : mixed(d.accent, '#ffffff', 0.35)));
  },
  ruff: ({ pen, line, fill, pale }) => {
    for (let i = 0; i < 6; i++) {
      oval(pen, -24 + i * 9, Math.sin(i) * 3, 9, 12);
      fill(pale);
      line(3.6);
    }
  },
  scarf: ({ pen, line, fill }, color) => {
    pen.beginPath();
    pen.roundRect(-28, -8, 52, 15, 7);
    fill(color);
    line(4.5);
    poly(pen, [
      [-22, 4],
      [-32, 36],
      [-16, 34],
      [-10, 6],
    ]);
    fill(color);
    line(4.5);
  },
  lantern: ({ pen, line, fill, ink }, color) => {
    pen.beginPath();
    pen.moveTo(-14, -14);
    pen.lineTo(4, 4);
    line(3.4);
    pen.beginPath();
    pen.roundRect(-9, 4, 26, 30, 7);
    fill(color);
    line(4.5);
    oval(pen, 4, 20, 6, 9);
    fill('#fffbe0');
    pen.beginPath();
    pen.roundRect(-11, 0, 30, 8, 3);
    fill(ink);
  },
  gem: ({ pen, line, fill }, color) => {
    poly(pen, [
      [0, -12],
      [11, 0],
      [0, 15],
      [-11, 0],
    ]);
    fill(color);
    line(4);
  },
};

const TOPS = {
  crest: ({ pen, line, fill }, color) => {
    for (const [x, t, l] of [
      [-8, -0.7, 26],
      [0, -0.25, 34],
      [8, 0.2, 27],
    ])
      within(pen, x, 4, t, 1, () => {
        oval(pen, 0, -l / 2 - 4, 6, l / 2 + 4);
        fill(color);
        line(4);
      });
  },
  hood: ({ pen, line, fill, accent }, color, r) => {
    smooth(pen, [
      [-r * 1.15, 26],
      [-r * 0.95, -8],
      [-12, -48],
      [6, -66],
      [18, -44],
      [r * 0.95, -6],
      [r * 1.12, 22],
      [0, 2],
    ]);
    fill(color);
    line();
    pen.beginPath();
    pen.moveTo(-r * 0.86, 10);
    pen.quadraticCurveTo(0, -14, r * 0.84, 8);
    line(5, accent);
    oval(pen, 6, -58, 7, 7);
    fill(accent);
    line(3.4);
  },
  cone: ({ pen, line, fill, accent }, color, r) => {
    smooth(pen, [
      [-r * 1.2, 26],
      [-r, -6],
      [-16, -62],
      [0, -96],
      [16, -62],
      [r, -6],
      [r * 1.2, 24],
      [0, 0],
    ]);
    fill(color);
    line();
    for (const y of [-2, -26, -46]) {
      const k = r * 0.86 * (1 + y / 90);
      pen.beginPath();
      pen.moveTo(-k, y + 8);
      pen.quadraticCurveTo(0, y - 12, k, y + 8);
      line(4.6, accent);
    }
    within(pen, 0, -80, 0, 1, () => {
      star(pen, 0, -6, 13);
      fill(accent);
      line(3.4);
    });
  },
  chimney: ({ pen, line, fill, pale }, color) => {
    for (const [x, y, s] of [
      [2, -66, 11],
      [14, -82, 14],
      [-2, -98, 10],
    ]) {
      oval(pen, x, y, s, s * 0.86);
      fill(pale);
      line(3.6);
    }
    poly(pen, [
      [-17, 6],
      [-13, -44],
      [13, -44],
      [17, 6],
    ]);
    fill(color);
    line();
    pen.beginPath();
    pen.roundRect(-19, -53, 38, 13, 4);
    fill(mixed(color, '#ffffff', 0.2));
    line(4.5);
    pen.beginPath();
    pen.roundRect(-21, 0, 42, 11, 4);
    fill(mixed(color, '#ffffff', 0.12));
    line(4.5);
  },
  roofs: ({ pen, line, fill, accent, ink }, color) => {
    for (const [x, wide, high] of [
      [-26, 26, 26],
      [24, 28, 30],
      [0, 30, 44],
    ]) {
      pen.beginPath();
      pen.rect(x - wide / 2 + 3, -high + 8, wide - 6, high);
      fill('#f3e3cf');
      line(4);
      poly(pen, [
        [x - wide / 2 - 3, -high + 10],
        [x, -high - 14],
        [x + wide / 2 + 3, -high + 10],
      ]);
      fill(color);
      line(4);
      pen.beginPath();
      pen.roundRect(x - 4, -high + 15, 8, 10, 2);
      fill(accent);
      line(2.4, ink);
    }
    pen.beginPath();
    pen.rect(5, -76, 9, 20);
    fill(color);
    line(3.6);
  },
  flame: ({ pen, line, fill }) => {
    smooth(pen, [
      [-14, 6],
      [-20, -18],
      [-4, -50],
      [4, -30],
      [16, -40],
      [18, -10],
      [12, 6],
    ]);
    fill('#ff9a2e');
    line(4.5);
    smooth(pen, [
      [-6, 4],
      [-8, -10],
      [2, -28],
      [9, -10],
      [7, 4],
    ]);
    fill('#ffe28a');
  },
  parasol: ({ pen, line, fill, pale }, color, r) => {
    pen.beginPath();
    pen.moveTo(0, 10);
    pen.lineTo(0, -44);
    line(6);
    const wide = r * 1.75;
    pen.beginPath();
    pen.moveTo(-wide, -30);
    pen.quadraticCurveTo(0, -112, wide, -30);
    for (let i = 0; i < 4; i++) pen.quadraticCurveTo(wide - ((i + 0.5) * wide) / 2, -42, wide - ((i + 1) * wide) / 2, -30);
    pen.closePath();
    fill(color);
    pen.save();
    pen.clip();
    for (const k of [-1, 1]) {
      smooth(pen, [
        [k * wide * 0.5, -24],
        [k * wide * 0.12, -76],
        [0, -80],
        [k * wide * 0.02, -24],
      ]);
      fill(pale);
    }
    pen.restore();
    pen.beginPath();
    pen.moveTo(-wide, -30);
    pen.quadraticCurveTo(0, -112, wide, -30);
    for (let i = 0; i < 4; i++) pen.quadraticCurveTo(wide - ((i + 0.5) * wide) / 2, -42, wide - ((i + 1) * wide) / 2, -30);
    pen.closePath();
    line(4.5);
  },
  horns: ({ pen, line, fill }, color, r) => {
    for (const k of [-1, 1]) {
      smooth(pen, [
        [k * r * 0.35, 6],
        [k * r * 0.95, -10],
        [k * r * 0.9, -44],
        [k * r * 0.7, -20],
        [k * r * 0.1, 2],
      ]);
      fill(color);
      line(4);
    }
  },
  leaves: ({ pen, line, fill, ink }, color) => {
    for (const [t, k] of [
      [-0.75, 0.85],
      [0.75, 0.85],
      [0, 1.1],
    ])
      within(pen, 0, 6, t, k, () => {
        smooth(pen, [
          [0, 0],
          [-15, -26],
          [-6, -58],
          [0, -66],
          [6, -58],
          [15, -26],
        ]);
        fill(color);
        line(4.5);
        pen.beginPath();
        pen.moveTo(0, -6);
        pen.lineTo(0, -46);
        line(2.6, ink);
      });
  },
};

// Grown-ups: a long body under a head that is a fifth of the height.
const TALL = 1.32;
const onBody = (pen, act) => {
  pen.save();
  pen.scale(1, TALL);
  act();
  pen.restore();
};

const onNeck = (pen, act) => {
  pen.save();
  pen.translate(0, -96 * TALL);
  pen.scale(0.76, 0.76);
  pen.translate(0, 98);
  act();
  pen.restore();
};

function drawPerson(pen, look) {
  const { skin, hair, style, coat, legs, extra = 'none' } = look;
  const ink = mixed(coat, '#1c1230', 0.68);
  const line = (w = 4.5, color = ink) => {
    pen.lineWidth = w;
    pen.strokeStyle = color;
    pen.lineJoin = pen.lineCap = 'round';
    pen.stroke();
  };
  const fill = color => {
    pen.fillStyle = color;
    pen.fill();
  };
  if (style === 'long')
    onNeck(pen, () => {
      smooth(pen, [
        [-30, -140],
        [-34, -84],
        [-18, -70],
        [18, -70],
        [30, -96],
        [24, -146],
      ]);
      fill(hair);
      line();
    });
  onBody(pen, () => {
    if (extra === 'net') {
      pen.beginPath();
      pen.moveTo(-34, -2);
      pen.lineTo(-46, -150);
      line(8);
      pen.beginPath();
      pen.moveTo(-34, -2);
      pen.lineTo(-46, -150);
      line(4, '#c9a36b');
      oval(pen, -50, -160, 17, 20);
      line(5);
      pen.save();
      pen.clip();
      pen.fillStyle = 'rgba(255,255,255,.55)';
      pen.fillRect(-80, -190, 60, 60);
      for (let i = -5; i < 6; i++) {
        pen.beginPath();
        pen.moveTo(-70 + i * 7, -184);
        pen.lineTo(-34 + i * 7, -136);
        pen.moveTo(-34 + i * 7, -184);
        pen.lineTo(-70 + i * 7, -136);
        line(1.6);
      }
      pen.restore();
    }
    for (const x of [-12, 11]) {
      pen.beginPath();
      pen.roundRect(x - 8, -42, 16, 40, 7);
      fill(legs);
      line();
      pen.beginPath();
      pen.roundRect(x - 8, -9, 21, 10, 5);
      fill(ink);
    }
    smooth(pen, [
      [-28, -30],
      [-27, -74],
      [-14, -98],
      [16, -98],
      [28, -72],
      [30, -30],
    ]);
    fill(coat);
    line();
    for (const [x, t] of [
      [-26, 0.24],
      [27, -0.24],
    ])
      within(pen, x, -80, t, 1, () => {
        pen.beginPath();
        pen.roundRect(-7, -6, 14, 44, 7);
        fill(mixed(coat, '#ffffff', 0.1));
        line();
        oval(pen, 0, 40, 6.5, 6.5);
        fill(skin);
        line(3.4);
      });
    if (extra === 'apron') {
      smooth(pen, [
        [-16, -34],
        [-13, -84],
        [15, -84],
        [19, -34],
      ]);
      fill('#fff4e2');
      line(3.6);
    }
    if (extra === 'satchel') {
      pen.beginPath();
      pen.moveTo(-18, -92);
      pen.lineTo(24, -46);
      line(8, '#7a4b2c');
      pen.beginPath();
      pen.roundRect(12, -52, 28, 23, 6);
      fill('#a86a3c');
      line();
    }
    if (extra === 'tools')
      for (const [x, h] of [
        [-9, 13],
        [1, 18],
        [10, 11],
      ]) {
        pen.beginPath();
        pen.roundRect(x - 3, -64 - h, 6, h + 6, 3);
        fill('#d9dde6');
        line(3);
      }
    if (extra === 'tools') {
      pen.beginPath();
      pen.roundRect(-18, -64, 38, 15, 4);
      fill('#8a5a34');
      line(3.6);
    }
  });
  onNeck(pen, () => {
    oval(pen, 2, -122, 27, 28);
    fill(skin);
    line();
    for (const x of [-4, 16]) {
      oval(pen, x, -121, 3.4, 4.6);
      fill('#231a38');
    }
    pen.beginPath();
    pen.arc(7, -113, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    line(3, '#5b2f3a');
    for (const x of [-12, 21]) {
      oval(pen, x, -112, 5, 3.2);
      fill('rgba(240,90,90,.35)');
    }
    if (style === 'cap') {
      pen.beginPath();
      pen.arc(0, -128, 28, Math.PI, 0);
      pen.lineTo(46, -127);
      pen.lineTo(44, -121);
      pen.lineTo(-28, -121);
      pen.closePath();
      fill(mixed(coat, '#1c1230', 0.25));
      line();
    } else if (style === 'scarf') {
      smooth(pen, [
        [-32, -108],
        [-30, -148],
        [4, -160],
        [30, -140],
        [22, -132],
        [-14, -136],
        [-20, -104],
      ]);
      fill(hair);
      line();
    } else {
      if (style === 'bun') {
        oval(pen, -14, -158, 13, 12);
        fill(hair);
        line();
      }
      if (style === 'curls')
        for (const [x, y] of [
          [-26, -118],
          [-28, -134],
          [-18, -148],
          [-2, -154],
          [14, -150],
          [25, -140],
        ]) {
          oval(pen, x, y, 12, 12);
          fill(hair);
          line();
        }
      smooth(pen, [
        [-30, -110],
        [-30, -144],
        [0, -158],
        [30, -144],
        [31, -126],
        [12, -138],
        [-14, -134],
        [-22, -112],
      ]);
      fill(hair);
      line();
    }
    if (extra === 'hat') {
      oval(pen, 1, -141, 42, 9);
      fill(mixed(coat, '#1c1230', 0.3));
      line();
      smooth(pen, [
        [-22, -142],
        [-20, -172],
        [4, -178],
        [24, -170],
        [24, -142],
      ]);
      fill(mixed(coat, '#1c1230', 0.3));
      line();
      pen.beginPath();
      pen.moveTo(-20, -147);
      pen.lineTo(23, -147);
      line(6, '#f0b8d8');
    }
  });
}

// The player: a mender with a long coat, a satchel and a key on the back. Seen from behind when walking away.
const MENDER = { skin: '#d9a07a', hair: '#4a3140', style: 'scarf', coat: '#3f63b8', legs: '#39405c', extra: 'satchel' };
function drawMenderBack(pen) {
  const ink = '#1d1c3f';
  const line = (w = 4.5, color = ink) => {
    pen.lineWidth = w;
    pen.strokeStyle = color;
    pen.lineJoin = pen.lineCap = 'round';
    pen.stroke();
  };
  const fill = color => {
    pen.fillStyle = color;
    pen.fill();
  };
  onBody(pen, () => {
    for (const x of [-12, 11]) {
      pen.beginPath();
      pen.roundRect(x - 8, -42, 16, 40, 7);
      fill(MENDER.legs);
      line();
      pen.beginPath();
      pen.roundRect(x - 9, -9, 18, 10, 5);
      fill(ink);
    }
    for (const [x, t] of [
      [-26, 0.24],
      [27, -0.24],
    ])
      within(pen, x, -80, t, 1, () => {
        pen.beginPath();
        pen.roundRect(-7, -6, 14, 44, 7);
        fill('#5273c4');
        line();
        oval(pen, 0, 40, 6.5, 6.5);
        fill(MENDER.skin);
        line(3.4);
      });
    smooth(pen, [
      [-28, -28],
      [-27, -74],
      [-14, -98],
      [16, -98],
      [28, -72],
      [30, -28],
    ]);
    fill(MENDER.coat);
    line();
    for (const [w, color] of [
      [10, ink],
      [5, '#ffd36e'],
    ]) {
      pen.beginPath();
      pen.moveTo(1, -78);
      pen.lineTo(1, -50);
      line(w, color);
      for (const s of [-1, 1]) {
        oval(pen, 1 + s * 11, -78, 9, 6.5);
        line(w, color);
      }
    }
  });
  onNeck(pen, () => {
    oval(pen, 0, -122, 28, 28);
    fill(MENDER.hair);
    line();
    smooth(pen, [
      [-32, -112],
      [-30, -148],
      [0, -158],
      [30, -148],
      [32, -112],
      [0, -100],
    ]);
    fill(MENDER.hair);
    line();
  });
}

// A picture as paper: the drawing with a cream edge cut around it.
const _pictures = new Map();
function paper(key, act, size = 512) {
  if (_pictures.has(key)) return _pictures.get(key);
  const fresh = () => {
    const pen = document.createElement('canvas').getContext('2d');
    pen.canvas.width = pen.canvas.height = size;
    return pen;
  };
  const flat = fresh();
  const edge = fresh();
  const out = fresh();
  const rim = size / 80;
  // A tall one is drawn smaller until nothing touches the edge.
  const within_ = () => {
    const all = flat.getImageData(0, 0, size, size).data;
    const free = 10;
    for (let i = 0; i < size; i += 3)
      for (let j = 0; j < free; j += 4)
        if (all[(j * size + i) * 4 + 3] || all[(i * size + j) * 4 + 3] || all[(i * size + size - 1 - j) * 4 + 3]) return false;
    return true;
  };
  for (let k = size / 230; k > 1; k *= 0.93) {
    flat.setTransform(1, 0, 0, 1, 0, 0);
    flat.clearRect(0, 0, size, size);
    flat.translate(size / 2, size * 0.94);
    flat.scale(k, k);
    act(flat);
    if (within_()) break;
  }
  edge.drawImage(flat.canvas, 0, 0);
  edge.globalCompositeOperation = 'source-in';
  edge.fillStyle = '#fff8ea';
  edge.fillRect(0, 0, size, size);
  for (let i = 0; i < 20; i++) out.drawImage(edge.canvas, Math.cos((i / 20) * TAU) * rim, Math.sin((i / 20) * TAU) * rim);
  out.drawImage(flat.canvas, 0, 0);
  _pictures.set(key, out.canvas);
  return out.canvas;
}

const portrait = (content, id, shut = false) => {
  const { look } = find(content, 'creatures', id);
  return paper(`${id} ${shut} ${JSON.stringify(look)}`, pen => drawCreature(pen, look, { shut }));
};

const personPicture = (content, id) => paper(id, pen => drawPerson(pen, find(content, 'people', id).look));
const menderPicture = back => paper(`mender ${back}`, pen => (back ? drawMenderBack(pen) : drawPerson(pen, MENDER)));

// The six hours: a shape for each as well as a colour, for the page and for signs in the world.
const HOURS = {
  dew: ['#39b8c4', 'M12 2C16 9 19 12 19 16a7 7 0 0 1-14 0C5 12 8 9 12 2Z'],
  bloom: ['#59b04a', 'M12 12C5 9 7 2 12 3c5-1 7 6 0 9Zm0 0c7-3 11 3 8 7-3 4-9 0-8-7Zm0 0c1 7-5 11-8 7-3-4 1-10 8-7Z'],
  blaze: [
    '#e0a81c',
    'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10ZM11 1h2v4h-2Zm0 18h2v4h-2ZM1 11h4v2H1Zm18 0h4v2h-4ZM4 5.400l1.400-1.400L8.300 6.900 6.900 8.300ZM15.700 17.100l1.400-1.400L20 18.600 18.600 20ZM4 18.600l2.900-2.900 1.400 1.400L5.400 20ZM15.700 6.900 18.600 4 20 5.400l-2.900 2.900Z',
  ],
  kiln: ['#d8643a', 'M8 2h8v3h-1c4 3 6 6 6 10 0 4-3 7-6 7H9c-3 0-6-3-6-7 0-4 2-7 6-10H8Z'],
  gloam: ['#9a6be0', 'M14 2a10 10 0 1 0 8 14A9 9 0 0 1 14 2Z'],
  hush: ['#5f74e0', 'M12 1l3 7.500 8 .5-6.200 5.200 2 7.800L12 17.700 5.200 22l2-7.800L1 9l8-.5Z'],
};
