// Melodies: bot players
(function (G) {
  'use strict';
  const E = G.Engine;

  function increments(card, placed, k) {
    if (card.isSpirit) return 0;
    if (card.isWhisper) return 3.6; // Expected value between 2 (alone) and 5 (shared)
    const a = placed + k - 1 >= 0 ? card.pts[placed + k - 1] : 0;
    const b = placed + k - 2 >= 0 ? card.pts[placed + k - 2] : 0;
    return a - b;
  }

  function potential(board, stacks, caps, whispers, sancCell, entry, spiritExpectedValue) {
    const card = entry.card;
    const left = card.pts.length - entry.placed;
    if (left <= 0) return 0;

    const fullNests = new Set();
    let bestPartial = 0;

    for (const pl of E.cardPlacements(board, card)) {
      const nest = pl.cells[0];
      if (nest === sancCell) continue;
      if (card.isWhisper ? (whispers && whispers[nest]) : caps[nest]) continue;
      let have = 0, need = 0, ok = true, exact = true;
      for (let k = 0; k < pl.cells.length; k++) {
        const ci = pl.cells[k];
        if (ci === sancCell) { ok = false; break; }
        const s = stacks[ci], tg = pl.targets[k];
        const targetLen = tg === '*K' ? 2 : tg.length;
        need += targetLen;
        if (E.matchStack(s, tg)) { have += targetLen; continue; }
        exact = false;
        if (caps[ci] || (whispers && whispers[ci]) || !E.canReachTarget(s, tg)) { ok = false; break; }
        have += s.length;
      }
      if (!ok) continue;
      if (exact) fullNests.add(nest);
      else bestPartial = Math.max(bestPartial, have / need);
    }

    if (card.isSpirit) {
      const expected = Math.max(8, spiritExpectedValue || 10);
      if (fullNests.size > 0) return expected * 0.95;
      return expected * bestPartial * bestPartial * 0.65;
    }

    let v = 0;
    const m = Math.min(fullNests.size, left);
    for (let k = 1; k <= m; k++) v += increments(card, entry.placed, k) * 0.95;
    if (m < left) v += increments(card, entry.placed, m + 1) * bestPartial * bestPartial * 0.58;
    return v;
  }

  function evaluate(board, p, stacks, caps, whispers, cards, done, spiritActivated, sancCell) {
    const sc = E.scoreRaw(board, stacks, caps, whispers, cards, done, p.spirit, spiritActivated, p.sanctuary, sancCell);
    let v = sc.total;
    for (const e of cards) {
      v += potential(board, stacks, caps, whispers, sancCell, e, sc.spiritPreview);
    }
    // Encourage progressing an active Sanctuary pillar toward height 4
    if (p.sanctuary && sancCell >= 0) {
      const sh = stacks[sancCell].length;
      if (sh < 4) {
        const adjMatch = board.nbrs[sancCell].filter((n) => stacks[n] && p.sanctuary.colors.includes(E.top(stacks[n]))).length;
        v += sh * (2.6 + adjMatch * 0.45);
      }
    }
    // Partial synergies
    for (let i = 0; i < board.n; i++) {
      if (i === sancCell) continue;
      const s = stacks[i];
      if (!s || caps[i] || (whispers && whispers[i])) continue;
      if (s === 'T') v += 0.6;
      else if (s === 'TT') v += 1.4;
      else if (s === 'K') v += 0.5;
      else if (s === 'Y' && !board.nbrs[i].some((n) => n !== sancCell && stacks[n] === 'Y')) v += 0.9;
    }
    return v;
  }

  // Beam search: best way to place a set of tokens (including Sanctuary building!)
  function planSet(board, p, tokens, beamWidth, noise) {
    let beam = [{ stacks: p.stacks.slice(), sancCell: p.sanctuaryCell, moves: [], left: tokens.slice(), value: 0 }];
    for (let step = 0; step < tokens.length; step++) {
      const next = new Map();
      for (const node of beam) {
        const tried = new Set();
        let placedAny = false;
        for (let h = 0; h < node.left.length; h++) {
          const color = node.left[h];
          if (tried.has(color)) continue;
          tried.add(color);

          for (let c = 0; c < board.n; c++) {
            if (p.caps[c] || (p.whispers && p.whispers[c])) continue;

            // Option A: normal placement (or continuing existing sanctuaryCell)
            const isExistingSanc = p.sanctuary && c === node.sancCell;
            const canNorm = isExistingSanc
              ? E.canStackSanctuary(p.sanctuary, node.stacks[c], color)
              : E.canStack(node.stacks[c], color);

            if (canNorm) {
              placedAny = true;
              const stacks = node.stacks.slice();
              stacks[c] += color;
              const key = stacks.join('|') + '@' + node.sancCell + '#' + node.left.length;
              if (!next.has(key)) {
                const left = node.left.slice();
                left.splice(h, 1);
                const value = evaluate(board, p, stacks, p.caps, p.whispers, p.cards, p.done, p.spiritActivated, node.sancCell) +
                  (noise ? Math.random() * noise : 0);
                next.set(key, { stacks, sancCell: node.sancCell, moves: node.moves.concat([{ color, cell: c, asSanctuary: false }]), left, value });
              }
            }

            // Option B: start a new Sanctuary pillar on an empty interior cell (with >= 4 neighbors)
            if (p.sanctuary && node.sancCell === -1 && node.stacks[c] === '' && p.sanctuary.colors.includes(color) && board.nbrs[c].length >= 4) {
              placedAny = true;
              const stacks = node.stacks.slice();
              stacks[c] += color;
              const key = stacks.join('|') + '@' + c + '#' + node.left.length;
              if (!next.has(key)) {
                const left = node.left.slice();
                left.splice(h, 1);
                const value = evaluate(board, p, stacks, p.caps, p.whispers, p.cards, p.done, p.spiritActivated, c) +
                  (noise ? Math.random() * noise : 0);
                next.set(key, { stacks, sancCell: c, moves: node.moves.concat([{ color, cell: c, asSanctuary: true }]), left, value });
              }
            }
          }
        }
        if (!placedAny) {
          next.set(node.stacks.join('|') + '@' + node.sancCell + '#x' + node.left.length, Object.assign({}, node, { left: [] }));
        }
      }
      beam = [...next.values()].sort((a, b) => b.value - a.value).slice(0, beamWidth);
      if (!beam.length) break;
    }
    return beam[0];
  }

  function pickCard(st, p, board, difficulty) {
    if (p.cards.length >= E.MAX_CARDS) return -1;
    if (difficulty === 'easy' && Math.random() < 0.3) return -1;
    let best = -1, bestV = -Infinity;
    st.market.forEach((card, i) => {
      if (!card) return;
      const entry = { card, placed: 0 };
      const maxPts = card.isWhisper ? card.pts.length * 4 : card.pts[card.pts.length - 1];
      let v = potential(board, p.stacks, p.caps, p.whispers, p.sanctuaryCell, entry, 0) + 0.14 * maxPts;
      if (difficulty === 'easy') v += Math.random() * 6;
      if (v > bestV) { bestV = v; best = i; }
    });
    return best;
  }

  function placeCubes(st, board) {
    const pi = st.current, p = st.players[pi];
    const placed = [];
    for (let guard = 0; guard < 40; guard++) {
      // First check if Sanctuary can free a final animal cube for instant completion!
      let freed = false;
      for (let slot = 0; slot < p.cards.length; slot++) {
        if (E.canFreeToSanctuary(st, pi, slot)) {
          const name = p.cards[slot].card.name, emoji = p.cards[slot].card.emoji;
          E.freeAnimalToSanctuary(st, slot);
          placed.push({ name, emoji });
          freed = true;
          break;
        }
      }
      if (freed) continue;

      let best = null;
      p.cards.forEach((e, slot) => {
        for (const cell of E.nestCells(st, pi, slot)) {
          const caps = p.caps.slice();
          const whispers = p.whispers.slice();
          if (e.card.isWhisper) whispers[cell] = { emoji: e.card.emoji, name: e.card.name };
          else caps[cell] = { emoji: e.card.emoji, spirit: !!e.card.isSpirit, name: e.card.name };

          const willComplete = e.placed + 1 >= e.card.pts.length;
          const nextActivated = p.spiritActivated || (!!e.card.isSpirit && willComplete);
          const cards = p.cards.map((x) => (x === e ? { card: x.card, placed: x.placed + 1 } : x));
          const v = evaluate(board, p, p.stacks, caps, whispers, cards, p.done, nextActivated, p.sanctuaryCell);
          if (!best || v > best.v) best = { slot, cell, v, name: e.card.name, emoji: e.card.emoji };
        }
      });
      if (!best) return placed;
      E.placeCube(st, best.slot, best.cell);
      placed.push(best);
    }
    return placed;
  }

  function playTurn(st) {
    const difficulty = st.opts.difficulty || 'normal';
    const beamWidth = difficulty === 'easy' ? 3 : difficulty === 'hard' ? 18 : 9;
    const noise = difficulty === 'easy' ? 5 : 0;
    const p = st.players[st.current];
    const board = E.board(st);

    const ci = pickCard(st, p, board, difficulty);
    let tookName = '';
    if (ci >= 0) {
      tookName = st.market[ci].name;
      E.takeCard(st, ci);
    }

    let best = null;
    st.display.forEach((set, i) => {
      if (!set) return;
      const plan = planSet(board, p, set, beamWidth, noise);
      if (plan && (!best || plan.value > best.plan.value)) best = { i, plan };
    });
    if (best) {
      E.takeSet(st, best.i);
      for (const mv of best.plan.moves) {
        const h = st.turn.hand.indexOf(mv.color);
        if (h >= 0) E.placeToken(st, h, mv.cell, mv.asSanctuary);
      }
    }
    const cubes = placeCubes(st, board);
    const s = E.score(st, st.current);
    const parts = [`${p.name} placed ${best ? best.plan.moves.length : 0}`];
    if (tookName) parts.push(`took ${tookName}`);
    if (cubes.length) parts.push(`settled ${cubes.length}`);
    E.log(st, `${parts.join(', ')} · ${s.total} pts`);
  }

  G.AI = { playTurn, potential, planSet };
})(typeof window !== 'undefined' ? window : globalThis);
