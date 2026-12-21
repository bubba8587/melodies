// Melodies: static game data
(function (G) {
  'use strict';

  const TOKENS = {
    W: {
      name: 'Water', short: 'Water',
      fill: '#5ba9d0', top: '#78c2e6', side: '#3a7fa3', dark: '#22526b', ink: '#eaf7fd',
      desc: 'Place on empty spaces. Side A: longest river. Side B: split into islands.',
    },
    Y: {
      name: 'Field', short: 'Field',
      fill: '#ecc44d', top: '#f7d86e', side: '#c79b26', dark: '#75580c', ink: '#fffbea',
      desc: 'Place on empty spaces. 5 pts per connected group of 2+ yellow tokens.',
    },
    R: {
      name: 'Mountain', short: 'Mountain',
      fill: '#9aa0a8', top: '#b7bdc4', side: '#6d747d', dark: '#3e444c', ink: '#f2f4f7',
      desc: 'Stacks up to 3 high. Scores 1 / 3 / 7 pts if adjacent to another mountain.',
    },
    T: {
      name: 'Trunk', short: 'Trunk',
      fill: '#9f6d43', top: '#ba8456', side: '#734a28', dark: '#472c15', ink: '#faefe6',
      desc: 'Stacks up to 2 high. Bare trunks score 0 — top with Green to form trees.',
    },
    G: {
      name: 'Leaves', short: 'Tree',
      fill: '#66a856', top: '#82c472', side: '#478039', dark: '#254a1c', ink: '#eef9eb',
      desc: 'Place on empty or 1–2 trunks. Trees score 1 / 3 / 7 pts by height.',
    },
    K: {
      name: 'Building', short: 'Building',
      fill: '#d15a47', top: '#e67462', side: '#a33a2a', dark: '#5e1c12', ink: '#fff0ed',
      desc: 'Place on empty, or on 1 Red/Brown/Grey. Height-2 scores 5 pts with 3+ neighbor colors.',
    },
  };

  // 120-token bag
  const BAG = { W: 23, R: 23, T: 21, G: 19, Y: 19, K: 15 };

  function board23() {
    const out = [];
    const widths = [5, 4, 5, 4, 5];
    for (let r = 0; r < widths.length; r++) {
      const w = widths[r];
      const qStart = -Math.floor(r / 2);
      for (let i = 0; i < w; i++) out.push([qStart + i, r]);
    }
    return out;
  }

  function board60() {
    const out = [];
    const widths = [9, 8, 9, 8, 9, 8, 9];
    for (let r = 0; r < widths.length; r++) {
      const w = widths[r];
      const qStart = -Math.floor(r / 2);
      for (let i = 0; i < w; i++) out.push([qStart + i, r]);
    }
    return out;
  }

  function hexRadius(n) {
    const out = [];
    for (let r = -n; r <= n; r++)
      for (let q = Math.max(-n, -n - r); q <= Math.min(n, n - r); q++) out.push([q, r]);
    return out;
  }

  function offsetRows(rows, cols) {
    const out = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) out.push([c - (r - (r & 1)) / 2, r]);
    return out;
  }

  // Side C (Grand Plaza): 23-hex board minus the exact center hex (1, 2)
  const plazaCells = board23().filter(([q, r]) => !(q === 1 && r === 2));

  // Side D (Sunlit Drylands): 8 arid hexes that require adjacent Water to score Trees & Fields
  const drySet = new Set(['0,0', '4,0', '1,1', '2,1', '0,2', '2,2', '0,3', '1,4']);

  const BOARDS = {
    river: {
      id: 'river',
      name: 'Side A · River',
      shortName: 'Side A (River)',
      waterMode: 'river',
      desc: '23 spaces · Score your longest continuous river path.',
      cells: board23(),
      endAt: 2,
    },
    river_large: {
      id: 'river_large',
      name: 'River (Large)',
      shortName: 'River (Large)',
      waterMode: 'river',
      bagScale: 2.6,
      desc: '60 spaces · Sprawling river board with a scaled 312-token pouch.',
      cells: board60(),
      endAt: 2,
    },
    islands: {
      id: 'islands',
      name: 'Side B · Islands',
      shortName: 'Side B (Islands)',
      waterMode: 'islands',
      gimmick: 'Water splits the board into separate landmasses. Score 5 pts per landmass instead of a river.',
      desc: '23 spaces · Score 5 pts per landmass separated by water.',
      cells: board23(),
      endAt: 2,
    },
    plaza: {
      id: 'plaza',
      name: 'Side C · Grand Plaza',
      shortName: 'Side C (Plaza)',
      waterMode: 'river',
      buildingRule: 'plaza4', // 8 pts if surrounded by 4+ distinct top colors
      gimmick: 'Center space is blocked. Buildings score 8 pts instead of 5 when surrounded by 4+ distinct terrain colors.',
      desc: '22 spaces (center plaza blocked) · Buildings score 8 pts with 4+ neighbor colors.',
      cells: plazaCells,
      endAt: 2,
    },
    drylands: {
      id: 'drylands',
      name: 'Side D · Sunlit Drylands',
      shortName: 'Side D (Drylands)',
      waterMode: 'river',
      dryCells: drySet, // Dry spaces need adjacent Water; irrigated Trees score 2/4/8, Fields score 6!
      gimmick: 'Dashed sun spaces are dry. Place Water adjacent to irrigate them — irrigated Trees score 2 / 4 / 8 and Fields score 6.',
      desc: '23 spaces · Irrigate Dry hexes with Water for boosted Trees (2/4/8) & Fields (6).',
      cells: board23(),
      endAt: 2,
    },
    valley: {
      id: 'valley',
      name: 'Grand Valley',
      shortName: 'Grand Valley',
      waterMode: 'river',
      desc: '25 spaces · Expanded river board for bigger combos.',
      cells: offsetRows(5, 5),
      endAt: 2,
    },
    archipelago: {
      id: 'archipelago',
      name: 'Meadow Isles',
      shortName: 'Meadow Isles',
      waterMode: 'islands',
      gimmick: 'Hexagonal island map. Water splits landmasses for 5 pts each instead of a river.',
      desc: '22 spaces · Hexagonal islands layout.',
      cells: hexRadius(2).concat([[0, -3], [3, 0], [-3, 3]]),
      endAt: 2,
    },
  };

  function t(c, h) {
    h = h || 1;
    if (c === 'G') return 'T'.repeat(h - 1) + 'G';
    if (c === 'K' && h === 2) return '*K';
    return c.repeat(h);
  }

  function biomeOf(cells) {
    const nest = cells[0][2];
    const map = { W: 'water', Y: 'field', R: 'mountain', G: 'forest', T: 'forest', K: 'village' };
    return map[nest] || 'forest';
  }

  function slugOf(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  let nid = 0;
  function C(name, emoji, pts, cells, set) {
    const slug = slugOf(name);
    return {
      id: 'c' + (nid++),
      name,
      emoji,
      pts,
      set: set || 'base',
      biome: biomeOf(cells),
      nestColor: cells[0][2],
      art: 'assets/animals/' + slug + '.jpg',
      cells: cells.map(([q, r, c, h]) => ({ q, r, s: t(c, h) })),
    };
  }

  // 32 Base Animal Cards + 12 Moonlit Cards — all 44 have individual watercolor portraits
  const CREATURES = [
    // 32 Base Cards (balanced tabletop patterns & point tracks)
    C('Alligator',  '🐊', [4, 9, 15],         [[0, 0, 'W'], [1, 0, 'W'], [2, 0, 'G', 3]]),
    C('Ray',        '🦈', [4, 10, 16],        [[0, 0, 'W'], [1, 0, 'R'], [0, 1, 'R']]),
    C('Boar',       '🐗', [3, 6, 10, 16],     [[0, 0, 'W'], [1, 0, 'R', 3]]),
    C('Otter',      '🦦', [5, 10, 16],        [[0, 0, 'W'], [1, 0, 'G'], [2, 0, 'G']]),
    C('Frog',       '🐸', [2, 4, 6, 10, 15],  [[0, 0, 'W'], [1, 0, 'G']]),
    C('Duck',       '🦆', [2, 4, 8, 13],      [[0, 0, 'W'], [1, 0, 'K', 2]]),
    C('Flamingo',   '🦩', [4, 10, 16],        [[0, 0, 'W'], [1, 0, 'Y'], [0, 1, 'Y']]),
    C('Marmot',     '🦫', [5, 10, 16],        [[0, 0, 'K', 2], [1, 0, 'Y'], [2, 0, 'Y']]),
    C('Mouse',      '🐁', [5, 10, 17],        [[0, 0, 'K', 2], [0, 1, 'Y'], [-1, 0, 'Y']]),
    C('Peacock',    '🦚', [5, 10, 17],        [[0, 0, 'K', 2], [0, 1, 'W'], [-1, 0, 'W']]),
    C('Squirrel',   '🐿️', [4, 9, 15],         [[0, 0, 'K', 2], [1, 0, 'G', 3]]),
    C('Hedgehog',   '🦔', [5, 12],            [[0, 0, 'K', 2], [1, 0, 'G', 2], [0, 1, 'G', 2]]),
    C('Bee',        '🐝', [8, 18],            [[0, 0, 'G', 2], [0, 1, 'Y'], [-1, 1, 'Y'], [-1, 0, 'Y']]),
    C('Bear',       '🐻', [5, 11],            [[0, 0, 'G'], [1, 0, 'R', 2], [0, 1, 'R', 2]]),
    C('Rabbit',     '🐇', [5, 10, 17],        [[0, 0, 'G'], [1, 0, 'G'], [2, 0, 'K', 2]]),
    C('Macaque',    '🐒', [4, 9, 14],         [[0, 0, 'G', 2], [1, 0, 'W'], [0, 1, 'W']]),
    C('Cat',        '🐈', [4, 8, 13],         [[0, 0, 'G', 2], [1, 0, 'K', 2]]),
    C('Koala',      '🐨', [3, 6, 10, 15],     [[0, 0, 'G', 2], [1, 0, 'G']]),
    C('Wolf',       '🐺', [4, 10, 16],        [[0, 0, 'G', 3], [1, 0, 'Y'], [0, 1, 'Y']]),
    C('Kingfisher', '🐦', [5, 11, 18],        [[0, 0, 'G', 3], [0, 1, 'W'], [-1, 0, 'W']]),
    C('Penguin',    '🐧', [4, 10, 16],        [[0, 0, 'R'], [0, 1, 'W'], [-1, 0, 'W']]),
    C('Owl',        '🦉', [3, 6, 10, 15],     [[0, 0, 'R'], [1, 0, 'G', 3]]),
    C('Fox',        '🦊', [4, 9, 16],         [[0, 0, 'R'], [1, 0, 'R'], [2, 0, 'Y']]),
    C('Goat',       '🐐', [5, 11],            [[0, 0, 'R', 2], [1, 0, 'W'], [0, 1, 'W']]),
    C('Eagle',      '🦅', [5, 11],            [[0, 0, 'R', 3], [1, 0, 'Y']]),
    C('Meerkat',    '🐿️', [2, 5, 9, 14],      [[0, 0, 'R'], [1, 0, 'Y']]),
    C('Crow',       '🐦‍⬛', [4, 9],             [[0, 0, 'Y'], [0, 1, 'K', 2], [-1, 0, 'K', 2]]),
    C('Deer',       '🦌', [5, 12],            [[0, 0, 'Y'], [1, 0, 'Y'], [2, 0, 'R', 2]]),
    C('Stork',      '🦢', [5, 10, 17],        [[0, 0, 'Y'], [0, 1, 'G', 2], [-1, 0, 'G', 2]]),
    C('Raccoon',    '🦝', [6, 12],            [[0, 0, 'Y'], [0, 1, 'W'], [-1, 1, 'W'], [-1, 0, 'W']]),
    C('Ladybug',    '🐞', [2, 5, 8, 12, 17],  [[0, 0, 'Y'], [1, 0, 'G']]),
    C('Puma',       '🐆', [5, 11],            [[0, 0, 'Y'], [1, 0, 'G', 2], [2, 0, 'G', 2]]),

    // Moonlit Expansion (12 extra creatures)
    C('Snow Owl',   '🦉', [7, 15],        [[0, 0, 'R', 3], [1, 0, 'R', 3], [0, 1, 'G', 2]], 'moon'),
    C('Firefly',    '✨', [4, 9, 15],     [[0, 0, 'W'], [1, 0, 'G', 2], [0, 1, 'Y']], 'moon'),
    C('Bat',        '🦇', [6, 13],        [[0, 0, 'K', 2], [1, 0, 'R', 3]], 'moon'),
    C('Octopus',    '🐙', [6, 13, 21],    [[0, 0, 'W'], [1, 0, 'W'], [1, -1, 'W'], [0, -1, 'W']], 'moon'),
    C('Parrot',     '🦜', [7, 15],        [[0, 0, 'G', 3], [1, 0, 'G', 2], [2, 0, 'G']], 'moon'),
    C('Sloth',      '🦥', [9, 20],        [[0, 0, 'G', 3], [1, 0, 'G', 3], [0, 1, 'G', 3]], 'moon'),
    C('Red Panda',  '🦊', [5, 11, 18],    [[0, 0, 'G', 2], [1, 0, 'G', 2], [0, 1, 'R', 2]], 'moon'),
    C('Kangaroo',   '🦘', [5, 11, 18],    [[0, 0, 'Y'], [1, 0, 'Y'], [2, 0, 'R'], [-1, 0, 'Y']], 'moon'),
    C('Platypus',   '🦆', [5, 11, 18],    [[0, 0, 'W'], [1, 0, 'W'], [0, 1, 'K', 2]], 'moon'),
    C('Badger',     '🦡', [4, 9, 14],     [[0, 0, 'R'], [1, 0, 'G', 2], [0, 1, 'Y']], 'moon'),
    C('Hummingbird','🐦', [4, 9, 15],     [[0, 0, 'G', 2], [1, 0, 'Y'], [1, -1, 'W']], 'moon'),
    C('Phoenix',    '🦅', [8, 18],        [[0, 0, 'R', 3], [1, 0, 'K', 2], [-1, 0, 'G', 3]], 'moon'),
  ];

  // Whispers Module (10 Whisper cards shuffled into the Animal deck)
  // Whisper cubes can SHARE a hex with an Animal or Spirit cube (2 pts alone, 5 pts shared!)
  let wid = 0;
  function W(name, cubes, cells) {
    return {
      id: 'w' + (wid++),
      name,
      emoji: '🔮',
      isWhisper: true,
      pts: new Array(cubes).fill(0), // Points tallied per cube on board (2 alone / 5 shared)
      set: 'whisper',
      biome: biomeOf(cells),
      nestColor: cells[0][2],
      art: 'assets/animals/whisper.jpg',
      cells: cells.map(([q, r, c, h]) => ({ q, r, s: t(c, h) })),
    };
  }

  const WHISPERS = [
    W('Mist Whisper',   3, [[0, 0, 'W'], [1, 0, 'G']]),
    W('Breeze Whisper', 3, [[0, 0, 'Y'], [1, 0, 'G']]),
    W('Echo Whisper',   3, [[0, 0, 'R', 2], [1, 0, 'W']]),
    W('Canopy Whisper', 2, [[0, 0, 'G', 2], [1, 0, 'Y']]),
    W('Hearth Whisper', 2, [[0, 0, 'K', 2], [1, 0, 'G']]),
    W('Ripple Whisper', 3, [[0, 0, 'W'], [1, 0, 'W']]),
    W('Meadow Whisper', 3, [[0, 0, 'Y'], [1, 0, 'Y']]),
    W('Crag Whisper',   2, [[0, 0, 'R', 2], [1, 0, 'R']]),
    W('Grove Whisper',  2, [[0, 0, 'G', 3], [1, 0, 'W']]),
    W('Lantern Whisper',2, [[0, 0, 'K', 2], [1, 0, 'Y']]),
  ];

  // Nature's Spirits (10 Spirits)
  function S(id, name, emoji, text, cells, scoreFn) {
    return {
      id: 'sp_' + id,
      name,
      emoji,
      text,
      isSpirit: true,
      pts: [0],
      biome: biomeOf(cells),
      nestColor: cells[0][2],
      art: 'assets/spirit_aura.jpg',
      cells: cells.map(([q, r, c, h]) => ({ q, r, s: t(c, h) })),
      score: scoreFn,
    };
  }

  const SPIRITS = [
    S('lion', 'Sun Lion Spirit', '🦁',
      '+2 pts per Field of size 1–2, or +10 pts per Field of size 3+.',
      [[0, 0, 'Y'], [1, 0, 'G', 2], [-1, 0, 'Y']],
      (x) => x.yellowGroups.reduce((a, g) => a + (g.length >= 3 ? 10 : 2), 0)),

    S('butterfly', 'Butterfly Spirit', '🦋',
      '+5 pts per Field group (including single Yellow tokens).',
      [[0, 0, 'Y'], [1, 0, 'W'], [0, 1, 'W'], [1, 1, 'Y']],
      (x) => 5 * x.yellowGroups.length),

    S('stag', 'Stag Spirit', '🦌',
      '+4 pts per Tree of height 2 or 3.',
      [[0, 0, 'G', 2], [1, 0, 'G', 3], [-1, 0, 'G']],
      (x) => 4 * x.count((s) => s === 'TG' || s === 'TTG')),

    S('owl_sp', 'Woodland Owl Spirit', '🦉',
      '+3 pts per Tree of height 1–2, +1 pt per Tree of height 3.',
      [[0, 0, 'G', 3], [1, 0, 'G'], [0, 1, 'G']],
      (x) => 3 * x.count((s) => s === 'G' || s === 'TG') + x.count((s) => s === 'TTG')),

    S('cat_sp', 'Hearth Cat Spirit', '🐈',
      '+4 pts per connected group of Buildings (including singletons).',
      [[0, 0, 'K', 2], [1, 0, 'G'], [2, 0, 'K', 2]],
      (x) => 4 * x.buildingGroups.length),

    S('stork_sp', 'Village Stork Spirit', '🦢',
      '+6 pts per connected group of 2+ Buildings.',
      [[0, 0, 'K', 2], [1, 0, 'K', 2], [2, 0, 'Y']],
      (x) => 6 * x.buildingGroups.filter((g) => g.length >= 2).length),

    S('ram', 'Alpine Ram Spirit', '🐏',
      '+4 pts per Mountain of height 2 or 3 (even isolated).',
      [[0, 0, 'R', 3], [1, 0, 'R', 2]],
      (x) => 4 * x.count((s) => s === 'RR' || s === 'RRR')),

    S('marmot_sp', 'Alpine Marmot Spirit', '🦫',
      '+3 pts per Mountain of height 1–2, +1 pt per height 3 (even isolated).',
      [[0, 0, 'R', 2], [0, 1, 'R'], [-1, 0, 'R']],
      (x) => 3 * x.count((s) => s === 'R' || s === 'RR') + x.count((s) => s === 'RRR')),

    S('dragonfly', 'Dragonfly Spirit', '🪲',
      '+7 pts per connected group of 2+ Water tokens.',
      [[0, 0, 'W'], [1, 0, 'G', 2], [-1, 0, 'G', 2]],
      (x) => 7 * x.waterGroups.filter((g) => g.length >= 2).length),

    S('turtle', 'River Turtle Spirit', '🐢',
      '+2 pts per Water token on your board.',
      [[0, 0, 'W'], [1, 0, 'R', 2], [-1, 0, 'W']],
      (x) => 2 * x.count((s) => s === 'W')),
  ];

  // Sanctuaries Module (6 two-color 4-token Sanctuary Pillars)
  // Build a 4-token pillar using 2 of each color (in any order) on one hex.
  // Once complete: +3 pts per adjacent hex whose top token matches either color,
  // AND you can transfer the final 1 cube of a matching-color Animal card straight onto the Sanctuary!
  const SANCTUARIES = [
    { id: 'sanc_wg', name: 'Rivergrove Sanctuary',  emoji: '⛩️', colors: ['W', 'G'], desc: 'Stack 2 Water + 2 Leaves into a 4-high pillar. +3 pts per adjacent Water/Tree & frees final Water/Tree animals.' },
    { id: 'sanc_yr', name: 'Sunpeak Sanctuary',     emoji: '🏛️', colors: ['Y', 'R'], desc: 'Stack 2 Field + 2 Mountain into a 4-high pillar. +3 pts per adjacent Field/Mountain & frees final Field/Mountain animals.' },
    { id: 'sanc_kg', name: 'Hearthwood Sanctuary',  emoji: '🏡', colors: ['K', 'G'], desc: 'Stack 2 Building + 2 Leaves into a 4-high pillar. +3 pts per adjacent Building/Tree & frees final Building/Tree animals.' },
    { id: 'sanc_rw', name: 'Highwater Sanctuary',   emoji: '⛲', colors: ['R', 'W'], desc: 'Stack 2 Mountain + 2 Water into a 4-high pillar. +3 pts per adjacent Mountain/Water & frees final Mountain/Water animals.' },
    { id: 'sanc_yk', name: 'Golden Village Pillar', emoji: '🗼', colors: ['Y', 'K'], desc: 'Stack 2 Field + 2 Building into a 4-high pillar. +3 pts per adjacent Field/Building & frees final Field/Building animals.' },
    { id: 'sanc_yg', name: 'Wildbloom Sanctuary',   emoji: '🌺', colors: ['Y', 'G'], desc: 'Stack 2 Field + 2 Leaves into a 4-high pillar. +3 pts per adjacent Field/Tree & frees final Field/Tree animals.' },
  ];

  function soloSuns(total, boardId, usedSpirits) {
    let suns = 0;
    if (total >= 160) suns = 8;
    else if (total >= 150) suns = 7;
    else if (total >= 140) suns = 6;
    else if (total >= 130) suns = 5;
    else if (total >= 110) suns = 4;
    else if (total >= 90) suns = 3;
    else if (total >= 70) suns = 2;
    else if (total >= 40) suns = 1;
    if (boardId === 'islands' || boardId === 'archipelago') suns += 1;
    if (usedSpirits) suns = Math.max(0, suns - 1);
    return suns;
  }

  G.Data = { TOKENS, BAG, BOARDS, CREATURES, WHISPERS, SPIRITS, SANCTUARIES, t, soloSuns };
})(typeof window !== 'undefined' ? window : globalThis);
