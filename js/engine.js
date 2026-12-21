// Melodies: rules engine (no DOM)
(function (G) {
  'use strict';
  const D = G.Data;
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const MAX_CARDS = 4;

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    if (!seed) return Math.random;
    let a = typeof seed === 'number' ? (seed >>> 0) : hashSeed(String(seed));
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(a, rng) {
    const r = rng || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function dailyConfig(dateStr) {
    const d = dateStr || new Date().toISOString().slice(0, 10);
    const boards = ['river', 'islands', 'plaza', 'drylands'];
    const idx = hashSeed('board:' + d) % boards.length;
    return {
      bots: 0,
      difficulty: 'normal',
      board: boards[idx],
      moonlit: false,
      spirits: (hashSeed('sp:' + d) % 3) === 0,
      sanctuaries: false,
      whispers: false,
      daily: d,
      seed: 'melodies-daily-' + d,
    };
  }

  // Lookup maps for serialization
  const CARD_BY_ID = {};
  D.CREATURES.forEach((c) => { CARD_BY_ID[c.id] = c; });
  D.WHISPERS.forEach((w) => { CARD_BY_ID[w.id] = w; });
  D.SPIRITS.forEach((s) => { CARD_BY_ID[s.id] = s; });
  const SANC_BY_ID = {};
  D.SANCTUARIES.forEach((s) => { SANC_BY_ID[s.id] = s; });

  // ---------- Boards ----------
  const boardCache = {};
  function getBoard(id) {
    if (boardCache[id]) return boardCache[id];
    const def = D.BOARDS[id] || D.BOARDS.river;
    const cells = def.cells.map(([q, r]) => ({ q, r }));
    const index = new Map();
    cells.forEach((c, i) => index.set(c.q + ',' + c.r, i));
    const idx = (q, r) => { const v = index.get(q + ',' + r); return v === undefined ? -1 : v; };
    const nbrs = cells.map((c) => DIRS.map(([dq, dr]) => idx(c.q + dq, c.r + dr)).filter((i) => i >= 0));
    const dry = cells.map((c) => !!(def.dryCells && def.dryCells.has(c.q + ',' + c.r)));
    const b = {
      id: def.id, name: def.name, shortName: def.shortName,
      waterMode: def.waterMode, buildingRule: def.buildingRule || 'standard',
      hasDry: !!def.dryCells, dry, endAt: def.endAt,
      gimmick: def.gimmick || null, bagScale: def.bagScale || 1,
      cells, idx, nbrs, n: cells.length, placements: {},
    };
    boardCache[def.id] = b;
    return b;
  }

  // All 12 hex symmetries (6 rotations + 6 reflections/mirrors)
  function rot(q, r) { return [-r, q + r]; }
  function mirror(q, r) { return [r, q]; }
  function cardPlacements(board, card) {
    if (board.placements[card.id]) return board.placements[card.id];
    const out = [];
    const seen = new Set();
    const base = card.cells.map((c) => [c.q, c.r]);
    const flipped = base.map(([q, r]) => mirror(q, r));
    const syms = [];
    for (const start of [base, flipped]) {
      let offs = start;
      for (let k = 0; k < 6; k++) {
        syms.push(offs);
        offs = offs.map(([q, r]) => rot(q, r));
      }
    }
    board.cells.forEach((a) => {
      syms.forEach((o) => {
        const cells = o.map(([dq, dr]) => board.idx(a.q + dq, a.r + dr));
        if (cells.some((i) => i < 0)) return;
        const key = cells[0] + ':' + cells.map((c, i) => c + '=' + card.cells[i].s).slice(1).sort().join(',');
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ cells, targets: card.cells.map((c) => c.s) });
      });
    });
    board.placements[card.id] = out;
    return out;
  }

  // ---------- Stacking Rules ----------
  function canStack(stack, color) {
    const h = stack.length;
    if (h === 0) return true;
    switch (color) {
      case 'W': case 'Y': return false;
      case 'R': return h < 3 && /^R+$/.test(stack);
      case 'T': return stack === 'T';
      case 'G': return stack === 'T' || stack === 'TT';
      case 'K': return stack === 'K' || stack === 'T' || stack === 'R';
    }
    return false;
  }

  function canStackSanctuary(sanctuary, stack, color) {
    if (!sanctuary || !sanctuary.colors.includes(color) || stack.length >= 4) return false;
    let count = 0;
    for (let i = 0; i < stack.length; i++) if (stack[i] === color) count++;
    return count < 2; // 2 of each of the sanctuary's 2 colors -> height 4 pillar
  }

  function isSanctuaryDone(p) {
    return !!(p.sanctuary && p.sanctuaryCell >= 0 && p.stacks[p.sanctuaryCell].length === 4);
  }

  function isBuilding(s) { return s.length === 2 && s[1] === 'K'; }
  function isMountain(s) { return s.length >= 1 && /^R+$/.test(s); }
  function isTree(s) { return s === 'G' || s === 'TG' || s === 'TTG'; }
  function top(s) { return s ? s[s.length - 1] : ''; }

  function matchStack(stack, target) {
    if (target === '*K') return isBuilding(stack);
    return stack === target;
  }

  function canReachTarget(stack, target) {
    if (matchStack(stack, target)) return true;
    if (target === '*K') return stack === '' || stack === 'K' || stack === 'T' || stack === 'R';
    return target.startsWith(stack);
  }

  // ---------- Scoring ----------
  const RIVER_TABLE = [0, 0, 2, 5, 8, 11, 15];
  function riverValue(n) { return n < RIVER_TABLE.length ? RIVER_TABLE[n] : 15 + 4 * (n - 6); }

  function groups(board, stacks, pred) {
    const seen = new Array(board.n).fill(false);
    const res = [];
    for (let i = 0; i < board.n; i++) {
      if (seen[i] || !pred(stacks[i], i)) continue;
      const g = [];
      const st = [i];
      seen[i] = true;
      while (st.length) {
        const c = st.pop();
        g.push(c);
        for (const n of board.nbrs[c]) {
          if (!seen[n] && pred(stacks[n], n)) { seen[n] = true; st.push(n); }
        }
      }
      res.push(g);
    }
    return res;
  }

  function longestRiver(board, stacks, sancCell) {
    const waterCells = [];
    for (let i = 0; i < board.n; i++) if (i !== sancCell && stacks[i] === 'W') waterCells.push(i);
    if (waterCells.length === 0) return { length: 0, path: [] };
    if (waterCells.length === 1) return { length: 1, path: [waterCells[0]] };

    let bestLen = 1;
    let bestPath = [waterCells[0]];
    const parent = new Int16Array(board.n);
    const dist = new Int16Array(board.n);

    for (const start of waterCells) {
      dist.fill(-1);
      parent.fill(-1);
      const q = [start];
      dist[start] = 1;
      let head = 0, farNode = start, farDist = 1;
      while (head < q.length) {
        const u = q[head++];
        const du = dist[u];
        if (du > farDist) { farDist = du; farNode = u; }
        for (const v of board.nbrs[u]) {
          if (v !== sancCell && stacks[v] === 'W' && dist[v] === -1) {
            dist[v] = du + 1;
            parent[v] = u;
            q.push(v);
          }
        }
      }
      if (farDist > bestLen) {
        bestLen = farDist;
        const path = [];
        for (let cur = farNode; cur !== -1; cur = parent[cur]) path.push(cur);
        bestPath = path;
      }
    }
    return { length: bestLen, path: bestPath };
  }

  function terrainScoreDetailed(board, stacks, sancCell, sanctuary) {
    const sc = { water: 0, field: 0, mountain: 0, tree: 0, building: 0, sanctuary: 0 };
    const highlights = {
      water: [], islands: [],
      field: [], fieldDead: [],
      mountain: [], mountainDead: [],
      tree: [], treeDead: [],
      building: [], buildingDead: [],
      sanctuary: [],
    };
    const isSanc = (i) => i === sancCell && sancCell >= 0;

    // Side D (Drylands): a dry cell becomes irrigated (ordinary) if adjacent to Water
    const isOrdinary = (i) => {
      if (!board.hasDry || !board.dry[i]) return true;
      return board.nbrs[i].some((n) => !isSanc(n) && stacks[n] === 'W');
    };

    const waterGroups = groups(board, stacks, (s, i) => !isSanc(i) && s === 'W');
    const yellowGroups = groups(board, stacks, (s, i) => !isSanc(i) && s === 'Y');
    const buildingGroups = groups(board, stacks, (s, i) => !isSanc(i) && isBuilding(s));

    // Water: River vs Islands
    let riverLen = 0;
    if (board.waterMode === 'islands') {
      const landGroups = groups(board, stacks, (s, i) => isSanc(i) || s !== 'W');
      sc.water = landGroups.length * 5;
      highlights.islands = landGroups;
      for (let i = 0; i < board.n; i++) if (!isSanc(i) && stacks[i] === 'W') highlights.water.push(i);
    } else {
      const rv = longestRiver(board, stacks, sancCell);
      riverLen = rv.length;
      sc.water = riverValue(rv.length);
      highlights.water = rv.path;
    }

    // Fields: 5 pts (or 6 pts on Side D if at least one tile is ordinary/irrigated)
    for (const g of yellowGroups) {
      if (g.length >= 2) {
        if (!board.hasDry || g.some((i) => isOrdinary(i))) {
          sc.field += board.hasDry ? 6 : 5;
          g.forEach((i) => highlights.field.push(i));
        } else {
          g.forEach((i) => highlights.fieldDead.push(i));
        }
      } else {
        g.forEach((i) => highlights.fieldDead.push(i));
      }
    }

    const bldgNeed = board.buildingRule === 'plaza4' ? 4 : 3;
    const bldgPts = board.buildingRule === 'plaza4' ? 8 : 5;
    const treeTable = board.hasDry ? [2, 4, 8] : [1, 3, 7];

    for (let i = 0; i < board.n; i++) {
      if (isSanc(i)) continue;
      const s = stacks[i];
      if (!s) continue;
      if (isMountain(s)) {
        const hasAdj = board.nbrs[i].some((n) => !isSanc(n) && isMountain(stacks[n]));
        if (hasAdj) {
          sc.mountain += [1, 3, 7][s.length - 1];
          highlights.mountain.push(i);
        } else {
          highlights.mountainDead.push(i);
        }
      } else if (isTree(s)) {
        if (isOrdinary(i)) {
          sc.tree += treeTable[s.length - 1];
          highlights.tree.push(i);
        } else {
          highlights.treeDead.push(i);
        }
      } else if (isBuilding(s)) {
        const colors = new Set();
        for (const n of board.nbrs[i]) {
          if (stacks[n]) colors.add(top(stacks[n]));
        }
        if (colors.size >= bldgNeed) {
          sc.building += bldgPts;
          highlights.building.push(i);
        } else {
          highlights.buildingDead.push(i);
        }
      }
    }

    // Completed Sanctuary scoring: +3 pts per adjacent cell whose top token matches either Sanctuary color
    if (sanctuary && sancCell >= 0 && stacks[sancCell] && stacks[sancCell].length === 4) {
      highlights.sanctuary.push(sancCell);
      for (const n of board.nbrs[sancCell]) {
        const tp = top(stacks[n]);
        if (tp && sanctuary.colors.includes(tp)) {
          sc.sanctuary += 3;
          highlights.sanctuary.push(n);
        }
      }
    }

    return { sc, highlights, riverLen, waterGroups, yellowGroups, buildingGroups, isOrdinary };
  }

  function cardPoints(entry) {
    if (entry.card.isSpirit || entry.card.isWhisper) return 0;
    return entry.placed ? entry.card.pts[entry.placed - 1] : 0;
  }

  function spiritScoreValue(spirit, stacks, waterGroups, yellowGroups, buildingGroups, sancCell) {
    if (!spirit) return 0;
    const ctx = {
      waterGroups,
      yellowGroups,
      buildingGroups,
      count: (f) => stacks.reduce((a, s, i) => a + (i !== sancCell && s && f(s) ? 1 : 0), 0),
    };
    return spirit.score(ctx);
  }

  function scoreRaw(board, stacks, caps, whispers, cards, done, spirit, spiritActivated, sanctuary, sanctuaryCell) {
    const det = terrainScoreDetailed(board, stacks, sanctuaryCell, sanctuary);
    const sc = det.sc;
    let animals = 0;
    for (const e of cards) animals += cardPoints(e);
    for (const e of done) animals += cardPoints(e);

    // Whispers scoring: 2 pts alone, 5 pts when sharing a space with an Animal/Spirit cube!
    let whisperPts = 0;
    if (whispers) {
      for (let i = 0; i < board.n; i++) {
        if (whispers[i]) whisperPts += caps[i] ? 5 : 2;
      }
    }

    let spiritPts = 0;
    let spiritPreview = 0;
    if (spirit) {
      spiritPreview = spiritScoreValue(spirit, stacks, det.waterGroups, det.yellowGroups, det.buildingGroups, sanctuaryCell);
      if (spiritActivated) spiritPts = spiritPreview;
    }

    const terrain = sc.water + sc.field + sc.mountain + sc.tree + sc.building + sc.sanctuary;
    return Object.assign({}, sc, {
      terrain,
      animals,
      whispers: whisperPts,
      spirit: spiritPts,
      spiritPreview,
      total: terrain + animals + whisperPts + spiritPts,
      riverLen: det.riverLen,
      islandCount: det.highlights.islands.length,
      highlights: det.highlights,
    });
  }

  // ---------- Game State ----------
  function newGame(opts) {
    opts = Object.assign({
      bots: 2, difficulty: 'normal', board: 'river',
      moonlit: false, spirits: false, sanctuaries: false, whispers: false,
      seed: null, daily: null,
    }, opts);
    const rng = makeRng(opts.seed);
    const isSolo = opts.bots === 0;
    const board = getBoard(opts.board);
    const bag = [];
    const bagScale = board.bagScale || 1;
    for (const [c, n] of Object.entries(D.BAG)) {
      const cnt = Math.round(n * bagScale);
      for (let i = 0; i < cnt; i++) bag.push(c);
    }
    shuffle(bag, rng);

    let deckCards = D.CREATURES.filter((c) => c.set === 'base' || (opts.moonlit && c.set === 'moon')).slice();
    if (opts.whispers) deckCards = deckCards.concat(D.WHISPERS.slice());
    const deck = shuffle(deckCards, rng);

    const names = ['You', 'Wren', 'Juniper', 'Basil'];
    const players = [];
    const nPlayers = 1 + opts.bots;
    for (let i = 0; i < nPlayers; i++) {
      players.push({
        name: names[i],
        human: i === 0,
        stacks: new Array(board.n).fill(''),
        caps: new Array(board.n).fill(null),
        whispers: new Array(board.n).fill(null),
        cards: [],
        done: [],
        spirit: null,
        spiritActivated: false,
        spiritChoices: null,
        sanctuary: null,
        sanctuaryChoices: null,
        sanctuaryCell: -1,
        sanctuaryCubes: [],
        lastCells: [],
      });
    }
    const displaySlots = isSolo ? 3 : 5;
    const marketSize = isSolo ? 3 : 5;

    const st = {
      opts, solo: isSolo, daily: opts.daily || null, boardId: board.id,
      displaySlots, marketSize, players, bag, discarded: 0, deck,
      display: [], market: [], current: 0, round: 1,
      turn: null, endTriggered: false, over: false, log: [],
    };

    if (opts.spirits) {
      const sp = shuffle(D.SPIRITS.slice(), rng);
      players.forEach((p, i) => { p.spiritChoices = [sp[2 * i], sp[2 * i + 1]]; });
    }
    if (opts.sanctuaries) {
      const sc = shuffle(D.SANCTUARIES.slice(), rng);
      players.forEach((p, i) => { p.sanctuaryChoices = [sc[(2 * i) % sc.length], sc[(2 * i + 1) % sc.length]]; });
    }

    for (let i = 0; i < displaySlots; i++) st.display.push(bag.splice(0, 3));
    for (let i = 0; i < marketSize; i++) st.market.push(deck.pop() || null);
    startTurn(st);
    return st;
  }

  function board(st) { return getBoard(st.boardId); }
  function cur(st) { return st.players[st.current]; }

  function startTurn(st) {
    st.turn = { setIdx: null, hand: [], tookCard: false, discardedCard: false, history: [] };
    cur(st).lastCells = [];
  }

  function log(st, msg) { st.log.push(msg); if (st.log.length > 200) st.log.shift(); }

  function legalCells(st, pi, color, asSanctuary) {
    const p = st.players[pi], out = [];
    for (let i = 0; i < p.stacks.length; i++) {
      if (p.caps[i] || p.whispers[i]) continue;
      if (p.sanctuary && i === p.sanctuaryCell) {
        if (canStackSanctuary(p.sanctuary, p.stacks[i], color)) out.push(i);
      } else if (asSanctuary) {
        if (p.sanctuary && p.sanctuaryCell === -1 && p.stacks[i] === '' && p.sanctuary.colors.includes(color)) out.push(i);
      } else {
        if (canStack(p.stacks[i], color)) out.push(i);
      }
    }
    return out;
  }

  function takeSet(st, i) {
    const t = st.turn;
    if (t.setIdx !== null || !st.display[i]) return false;
    t.setIdx = i;
    t.hand = st.display[i].slice();
    st.display[i] = null;
    t.history.push({ type: 'set', i });
    return true;
  }

  function placeToken(st, handIdx, cell, asSanctuary) {
    const t = st.turn, p = cur(st);
    const color = t.hand[handIdx];
    if (!color || p.caps[cell] || p.whispers[cell]) return false;

    let startedSanctuary = false;
    if (p.sanctuary && cell === p.sanctuaryCell) {
      if (!canStackSanctuary(p.sanctuary, p.stacks[cell], color)) return false;
    } else if (asSanctuary && p.sanctuary && p.sanctuaryCell === -1) {
      if (p.stacks[cell] !== '' || !p.sanctuary.colors.includes(color)) return false;
      p.sanctuaryCell = cell;
      startedSanctuary = true;
    } else {
      if (!canStack(p.stacks[cell], color)) return false;
    }

    p.stacks[cell] += color;
    t.hand.splice(handIdx, 1);
    p.lastCells.push(cell);
    t.history.push({ type: 'place', handIdx, color, cell, startedSanctuary });
    return true;
  }

  function takeCard(st, mi) {
    const t = st.turn, p = cur(st);
    if (t.tookCard || t.discardedCard || p.cards.length >= MAX_CARDS || !st.market[mi]) return false;
    const card = st.market[mi];
    p.cards.push({ card, placed: 0 });
    const refill = st.deck.pop() || null;
    st.market[mi] = refill;
    t.tookCard = true;
    t.history.push({ type: 'card', mi, card, refill });
    return true;
  }

  function discardMarketCard(st, mi) {
    const t = st.turn;
    if (!st.solo || t.tookCard || t.discardedCard || !st.market[mi]) return false;
    const card = st.market[mi];
    const refill = st.deck.pop() || null;
    st.market[mi] = refill;
    t.discardedCard = true;
    t.history.push({ type: 'discardCard', mi, card, refill });
    return true;
  }

  function nestOK(p, b, card, cell) {
    if (cell === p.sanctuaryCell) return false;
    if (card.isWhisper) {
      if (p.whispers && p.whispers[cell]) return false;
    } else {
      if (p.caps[cell]) return false;
    }
    for (const pl of cardPlacements(b, card)) {
      if (pl.cells[0] !== cell) continue;
      let ok = true;
      for (let k = 0; k < pl.cells.length; k++) {
        if (pl.cells[k] === p.sanctuaryCell || !matchStack(p.stacks[pl.cells[k]], pl.targets[k])) {
          ok = false; break;
        }
      }
      if (ok) return true;
    }
    return false;
  }

  function matchingPlacements(p, b, card) {
    const out = [];
    for (const pl of cardPlacements(b, card)) {
      const nest = pl.cells[0];
      if (nest === p.sanctuaryCell) continue;
      if (card.isWhisper ? (p.whispers && p.whispers[nest]) : p.caps[nest]) continue;
      let ok = true;
      for (let k = 0; k < pl.cells.length; k++) {
        if (pl.cells[k] === p.sanctuaryCell || !matchStack(p.stacks[pl.cells[k]], pl.targets[k])) {
          ok = false; break;
        }
      }
      if (ok) out.push(pl);
    }
    return out;
  }

  function nestCells(st, pi, slot) {
    const p = st.players[pi], e = p.cards[slot];
    if (!e) return [];
    const b = board(st), out = new Set();
    for (const pl of matchingPlacements(p, b, e.card)) out.add(pl.cells[0]);
    return [...out];
  }

  // Sanctuary power: transfer the final 1 cube of a matching-color Animal card to the Sanctuary
  function canFreeToSanctuary(st, pi, slot) {
    const p = st.players[pi], e = p.cards[slot];
    if (!e || !isSanctuaryDone(p)) return false;
    if (e.card.isSpirit || e.card.isWhisper) return false;
    if (e.placed !== e.card.pts.length - 1) return false;
    return p.sanctuary.colors.includes(e.card.nestColor);
  }

  function freeAnimalToSanctuary(st, slot) {
    const p = cur(st);
    if (!canFreeToSanctuary(st, st.current, slot)) return false;
    const e = p.cards[slot];
    e.placed++;
    p.sanctuaryCubes.push(e.card.emoji);
    p.cards.splice(slot, 1);
    p.done.push(e);
    st.turn.history.push({ type: 'sancFree', slot });
    return true;
  }

  function placeCube(st, slot, cell) {
    const p = cur(st), e = p.cards[slot];
    if (!e || !nestOK(p, board(st), e.card, cell)) return false;
    e.placed++;
    const isSpirit = !!e.card.isSpirit;
    const isWhisper = !!e.card.isWhisper;
    if (isWhisper) {
      p.whispers[cell] = { emoji: e.card.emoji, name: e.card.name };
    } else {
      p.caps[cell] = { emoji: e.card.emoji, spirit: isSpirit, name: e.card.name };
    }
    let completed = false;
    if (e.placed >= e.card.pts.length) {
      p.cards.splice(slot, 1);
      p.done.push(e);
      if (isSpirit) p.spiritActivated = true;
      completed = true;
    }
    st.turn.history.push({ type: 'cube', slot, cell, completed, isSpirit, isWhisper });
    return true;
  }

  function undo(st) {
    const t = st.turn, p = cur(st);
    const h = t.history.pop();
    if (!h) return false;
    if (h.type === 'set') {
      st.display[h.i] = t.hand.slice();
      t.hand = [];
      t.setIdx = null;
    } else if (h.type === 'place') {
      p.stacks[h.cell] = p.stacks[h.cell].slice(0, -1);
      if (h.startedSanctuary) p.sanctuaryCell = -1;
      t.hand.splice(h.handIdx, 0, h.color);
      p.lastCells.pop();
    } else if (h.type === 'card') {
      if (h.refill) st.deck.push(h.refill);
      st.market[h.mi] = h.card;
      p.cards.pop();
      t.tookCard = false;
    } else if (h.type === 'discardCard') {
      if (h.refill) st.deck.push(h.refill);
      st.market[h.mi] = h.card;
      t.discardedCard = false;
    } else if (h.type === 'cube') {
      if (h.isWhisper) p.whispers[h.cell] = null;
      else p.caps[h.cell] = null;
      let e;
      if (h.completed) {
        e = p.done.pop();
        p.cards.splice(h.slot, 0, e);
        if (h.isSpirit) p.spiritActivated = false;
      } else {
        e = p.cards[h.slot];
      }
      e.placed--;
    } else if (h.type === 'sancFree') {
      p.sanctuaryCubes.pop();
      const e = p.done.pop();
      e.placed--;
      p.cards.splice(h.slot, 0, e);
    }
    return true;
  }

  function mustTakeSet(st) { return st.turn.setIdx === null && st.display.some(Boolean); }

  function canEndTurn(st) {
    if (st.over) return false;
    if (mustTakeSet(st)) return false;
    return st.turn.hand.every((c) => legalCells(st, st.current, c, false).length === 0 && legalCells(st, st.current, c, true).length === 0);
  }

  function emptyCells(p) { return p.stacks.filter((s) => !s).length; }

  function endTurn(st) {
    if (!canEndTurn(st)) return false;
    const p = cur(st), t = st.turn;
    if (t.hand.length) {
      st.discarded += t.hand.length;
      log(st, `${p.name} discarded ${t.hand.length} unplaceable token(s).`);
    }

    if (st.solo) {
      for (let i = 0; i < st.display.length; i++) {
        if (st.display[i]) { st.discarded += st.display[i].length; st.display[i] = null; }
      }
      for (let i = 0; i < st.display.length; i++) {
        if (st.bag.length >= 3) st.display[i] = st.bag.splice(0, 3);
        else st.endTriggered = true;
      }
    } else {
      for (let i = 0; i < st.display.length; i++) {
        if (st.display[i]) continue;
        if (st.bag.length >= 3) st.display[i] = st.bag.splice(0, 3);
        else st.endTriggered = true;
      }
    }

    const b = board(st);
    if (!st.endTriggered && emptyCells(p) <= b.endAt) {
      st.endTriggered = true;
      log(st, `${p.name} filled their landscape! Final round!`);
    } else if (st.endTriggered && !st._announced) {
      log(st, 'The token pouch ran dry! Final round!');
    }
    if (st.endTriggered) st._announced = true;

    st.current = (st.current + 1) % st.players.length;
    if (st.current === 0) {
      if (st.endTriggered) {
        st.over = true;
        log(st, 'Game complete — tallying final scores!');
        return true;
      }
      st.round++;
    }
    startTurn(st);
    return true;
  }

  function score(st, pi) {
    const p = st.players[pi];
    return scoreRaw(board(st), p.stacks, p.caps, p.whispers, p.cards, p.done, p.spirit, p.spiritActivated, p.sanctuary, p.sanctuaryCell);
  }

  function chooseSpirit(st, pi, k) {
    const p = st.players[pi];
    if (!p.spiritChoices || p.spirit) return false;
    const sp = p.spiritChoices[k];
    p.spirit = sp;
    p.spiritActivated = false;
    p.cards.unshift({ card: sp, placed: 0 });
    return true;
  }

  function chooseSanctuary(st, pi, k) {
    const p = st.players[pi];
    if (!p.sanctuaryChoices || p.sanctuary) return false;
    p.sanctuary = p.sanctuaryChoices[k];
    return true;
  }

  function cubeCount(p) {
    return p.caps.filter(Boolean).length + (p.whispers ? p.whispers.filter(Boolean).length : 0) + (p.sanctuaryCubes ? p.sanctuaryCubes.length : 0);
  }

  // ---------- Serialization ----------
  function serialize(st) {
    if (!st) return null;
    return JSON.stringify({
      v: 3,
      opts: st.opts, solo: st.solo, daily: st.daily || null, boardId: st.boardId,
      displaySlots: st.displaySlots, marketSize: st.marketSize,
      bag: st.bag, discarded: st.discarded,
      deck: st.deck.map((c) => c.id),
      display: st.display,
      market: st.market.map((c) => (c ? c.id : null)),
      current: st.current, round: st.round,
      endTriggered: st.endTriggered, _announced: !!st._announced,
      over: st.over, log: st.log,
      turn: st.turn ? {
        setIdx: st.turn.setIdx, hand: st.turn.hand,
        tookCard: st.turn.tookCard, discardedCard: st.turn.discardedCard,
        history: st.turn.history.map((h) => {
          const copy = Object.assign({}, h);
          if (copy.card) copy.card = copy.card.id;
          if (copy.refill) copy.refill = copy.refill.id;
          return copy;
        }),
      } : null,
      players: st.players.map((p) => ({
        name: p.name, human: p.human,
        stacks: p.stacks, caps: p.caps, whispers: p.whispers,
        cards: p.cards.map((e) => ({ id: e.card.id, placed: e.placed })),
        done: p.done.map((e) => ({ id: e.card.id, placed: e.placed })),
        spirit: p.spirit ? p.spirit.id : null,
        spiritActivated: p.spiritActivated,
        spiritChoices: p.spiritChoices ? p.spiritChoices.map((s) => s.id) : null,
        sanctuary: p.sanctuary ? p.sanctuary.id : null,
        sanctuaryChoices: p.sanctuaryChoices ? p.sanctuaryChoices.map((s) => s.id) : null,
        sanctuaryCell: p.sanctuaryCell,
        sanctuaryCubes: p.sanctuaryCubes,
        lastCells: p.lastCells,
      })),
    });
  }

  function deserialize(str) {
    try {
      const raw = JSON.parse(str);
      if (!raw || raw.v !== 3) return null;
      return {
        opts: raw.opts, solo: raw.solo, daily: raw.daily || null, boardId: raw.boardId,
        displaySlots: raw.displaySlots, marketSize: raw.marketSize,
        bag: raw.bag, discarded: raw.discarded || 0,
        deck: raw.deck.map((id) => CARD_BY_ID[id]).filter(Boolean),
        display: raw.display,
        market: raw.market.map((id) => (id ? CARD_BY_ID[id] : null)),
        current: raw.current, round: raw.round,
        endTriggered: raw.endTriggered, _announced: raw._announced,
        over: raw.over, log: raw.log || [],
        turn: raw.turn ? {
          setIdx: raw.turn.setIdx, hand: raw.turn.hand,
          tookCard: raw.turn.tookCard, discardedCard: raw.turn.discardedCard,
          history: raw.turn.history.map((h) => {
            const copy = Object.assign({}, h);
            if (copy.card) copy.card = CARD_BY_ID[copy.card];
            if (copy.refill) copy.refill = CARD_BY_ID[copy.refill];
            return copy;
          }),
        } : null,
        players: raw.players.map((p) => ({
          name: p.name, human: p.human,
          stacks: p.stacks, caps: p.caps,
          whispers: p.whispers || new Array(p.stacks.length).fill(null),
          cards: p.cards.map((e) => ({ card: CARD_BY_ID[e.id], placed: e.placed })).filter((e) => e.card),
          done: p.done.map((e) => ({ card: CARD_BY_ID[e.id], placed: e.placed })).filter((e) => e.card),
          spirit: p.spirit ? CARD_BY_ID[p.spirit] : null,
          spiritActivated: p.spiritActivated,
          spiritChoices: p.spiritChoices ? p.spiritChoices.map((id) => CARD_BY_ID[id]) : null,
          sanctuary: p.sanctuary ? SANC_BY_ID[p.sanctuary] : null,
          sanctuaryChoices: p.sanctuaryChoices ? p.sanctuaryChoices.map((id) => SANC_BY_ID[id]) : null,
          sanctuaryCell: typeof p.sanctuaryCell === 'number' ? p.sanctuaryCell : -1,
          sanctuaryCubes: p.sanctuaryCubes || [],
          lastCells: p.lastCells || [],
        })),
      };
    } catch (_) {
      return null;
    }
  }

  G.Engine = {
    DIRS, MAX_CARDS, getBoard, board, cardPlacements, canStack, canStackSanctuary, isSanctuaryDone,
    isBuilding, isMountain, isTree, top, matchStack, canReachTarget,
    riverValue, longestRiver, terrainScoreDetailed, scoreRaw,
    newGame, dailyConfig, makeRng, legalCells, takeSet, placeToken, takeCard, discardMarketCard,
    placeCube, nestOK, nestCells, matchingPlacements, canFreeToSanctuary, freeAnimalToSanctuary,
    undo, canEndTurn, mustTakeSet, endTurn, score, chooseSpirit, chooseSanctuary,
    emptyCells, cardPoints, cubeCount, shuffle, log, serialize, deserialize,
  };
})(typeof window !== 'undefined' ? window : globalThis);
