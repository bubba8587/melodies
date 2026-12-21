// Melodies: bot players
(function (G) {
  'use strict';
  const E = G.Engine;

  function increments(card, placed, k) {
    if (card.isSpirit) return 0;
    if (card.isWhisper) return 3.4;
    const a = placed + k - 1 >= 0 ? card.pts[placed + k - 1] : 0;
    const b = placed + k - 2 >= 0 ? card.pts[placed + k - 2] : 0;
    return a - b;
  }

  function estimateTempo(st, board, stacks) {
    let empty = 0;
    for (let i = 0; i < board.n; i++) if (!stacks[i]) empty++;
    const boardTurns = Math.max(0, (empty - 2) / 2.2);
    const bagTurns = st ? st.bag.length / (Math.max(1, st.players.length) * 3) : 6;
    const turnsLeft = Math.min(boardTurns, bagTurns);
    return Math.max(0.05, Math.min(1, turnsLeft / 3.8));
  }

  function potential(board, stacks, caps, whispers, sancCell, entry, spiritExpectedValue, tempo) {
    const card = entry.card;
    const left = card.pts.length - entry.placed;
    if (left <= 0) return 0;
    const t = tempo == null ? 1 : tempo;

    const fullNests = new Set();
    let sharedFull = 0;
    let bestPartial = 0, secondPartial = 0;
    let bestPartialShared = false;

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
      const isShared = card.isWhisper ? !!caps[nest] : !!(whispers && whispers[nest]);
      if (exact) {
        if (!fullNests.has(nest)) {
          fullNests.add(nest);
          if (isShared) sharedFull++;
        }
      } else {
        const prog = have / need;
        if (prog > bestPartial) {
          secondPartial = bestPartial;
          bestPartial = prog;
          bestPartialShared = isShared;
        } else if (prog > secondPartial) {
          secondPartial = prog;
        }
      }
    }

    if (card.isSpirit) {
      const expected = Math.max(10, spiritExpectedValue || 12);
      if (fullNests.size > 0) return expected * 0.99;
      return expected * Math.pow(bestPartial, 1.45) * 0.78 * t;
    }

    if (card.isWhisper) {
      let v = 0;
      const m = Math.min(fullNests.size, left);
      const sharedUse = Math.min(sharedFull, m);
      v += sharedUse * 5.0 + (m - sharedUse) * 2.3;
      if (m < left && bestPartial > 0) {
        const base = bestPartialShared ? 5.0 : 2.5;
        v += base * Math.pow(bestPartial, 1.45) * 0.72 * t;
      }
      return v;
    }

    let v = 0;
    const m = Math.min(fullNests.size, left);
    for (let k = 1; k <= m; k++) v += increments(card, entry.placed, k) * 0.99;
    v += Math.min(sharedFull, m) * 2.9;
    if (m < left && bestPartial > 0) {
      const inc = increments(card, entry.placed, m + 1) + (bestPartialShared ? 2.4 : 0);
      v += inc * Math.pow(bestPartial, 1.45) * 0.76 * t;
      if (m + 1 < left && secondPartial > 0) {
        v += increments(card, entry.placed, m + 2) * Math.pow(secondPartial, 1.6) * 0.35 * t;
      }
    }
    return v;
  }

  function evaluate(st, board, p, stacks, caps, whispers, cards, done, spiritActivated, sancCell, useHeuristics) {
    const sc = E.scoreRaw(board, stacks, caps, whispers, cards, done, p.spirit, spiritActivated, p.sanctuary, sancCell);
    const tempo = estimateTempo(st, board, stacks);
    let v = sc.total;

    for (const e of cards) {
      v += potential(board, stacks, caps, whispers, sancCell, e, sc.spiritPreview, tempo);
    }

    // Encourage progressing an active Sanctuary pillar toward height 4
    if (p.sanctuary && sancCell >= 0) {
      const sh = stacks[sancCell].length;
      if (sh < 4) {
        const adjMatch = board.nbrs[sancCell].filter((n) => stacks[n] && p.sanctuary.colors.includes(E.top(stacks[n]))).length;
        v += sh * (2.8 + adjMatch * 0.55) * (0.35 + 0.65 * tempo);
      }
    }

    if (!useHeuristics) return v;

    // Terrain & board-specific setup heuristics scaled by remaining tempo
    // Key thresholds: T > 1.0 (beats 1-pt bush G) and TT > 3.0 (beats 3-pt TG) early/mid game,
    // then drop below 1.0 / 3.0 in the endgame so the bot caps trees for guaranteed points.
    const needColors = board.buildingColors || 3;
    for (let i = 0; i < board.n; i++) {
      if (i === sancCell) continue;
      const s = stacks[i];
      if (!s) continue;
      const capped = !!(caps[i] || (whispers && whispers[i]));
      const nbrs = board.nbrs[i];

      if (!capped) {
        if (s === 'T') {
          v += 1.45 * tempo;
        } else if (s === 'TT') {
          v += 3.55 * tempo;
        } else if (s === 'K') {
          const adjMtn = nbrs.some((n) => n !== sancCell && stacks[n] && stacks[n][0] === 'K');
          const hasEmptyNbr = nbrs.some((n) => n !== sancCell && !stacks[n]);
          v += (adjMtn ? 1.45 : hasEmptyNbr ? 0.75 : -0.5) * tempo;
        } else if (s === 'KK') {
          const adjMtn = nbrs.some((n) => n !== sancCell && stacks[n] && stacks[n][0] === 'K');
          if (adjMtn) v += 1.15 * tempo;
        } else if (s === 'Y') {
          let adjY = 0;
          for (const n of nbrs) if (n !== sancCell && stacks[n] === 'Y') adjY++;
          if (adjY === 0) v += 1.85 * tempo;
          else if (adjY >= 2) v -= 1.8; // 3+ connected fields waste a token
        }

        // Building base setup (K/T/R of height 1 surrounded by diverse terrain colors)
        if (s.length === 1 && (s === 'R' || s === 'K' || s === 'T')) {
          const seen = new Set();
          for (const n of nbrs) {
            if (n === sancCell || !stacks[n]) continue;
            seen.add(E.top(stacks[n]));
          }
          if (seen.size >= needColors - 1) v += (s === 'R' ? 1.35 : 0.65) * tempo;
        }
      }

      // Board-specific Water heuristics
      if (s === 'W') {
        if (board.hasDry) {
          let dryAdj = 0;
          for (const n of nbrs) {
            if (n !== sancCell && board.dry[n]) {
              dryAdj += (stacks[n] === 'Y' || stacks[n] === 'T' || stacks[n] === 'TT' || E.isTree(stacks[n])) ? 1.6 : 0.8;
            }
          }
          v += dryAdj * 0.9;
        } else if (board.waterMode === 'islands') {
          const adjW = nbrs.filter((n) => n !== sancCell && stacks[n] === 'W').length;
          if (adjW === 1 || nbrs.length <= 4) v += 0.65 * tempo;
        } else if (board.waterMode === 'river') {
          const adjW = nbrs.filter((n) => n !== sancCell && stacks[n] === 'W').length;
          if (adjW === 1) v += 0.55 * tempo;
          else if (adjW >= 3) v -= 0.85 * tempo; // branching water hurts longest-path river
        }
      }
    }

    return v;
  }

  // Beam search: best way to place a set of tokens (including Sanctuary building)
  function planSet(st, board, p, tokens, beamWidth, noise, useHeuristics) {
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
                const value = evaluate(st, board, p, stacks, p.caps, p.whispers, p.cards, p.done, p.spiritActivated, node.sancCell, useHeuristics) +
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
                const value = evaluate(st, board, p, stacks, p.caps, p.whispers, p.cards, p.done, p.spiritActivated, c, useHeuristics) +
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

  function scoreMarketCard(st, board, p, stacks, caps, whispers, sancCell, card, tempo, difficulty) {
    const entry = { card, placed: 0 };
    const pot = potential(board, stacks, caps, whispers, sancCell, entry, 0, tempo);
    const maxPts = card.isWhisper ? card.pts.length * 4 : card.pts[card.pts.length - 1];
    const perCube = maxPts / Math.max(1, card.pts.length);
    let v = pot + (0.16 * maxPts + 0.3 * perCube) * tempo;

    // Prefer easier-to-complete patterns slightly early on
    const patTokens = card.cells.reduce((acc, cell) => acc + (cell.s === '*K' ? 2 : cell.s.length), 0);
    v += Math.max(0, 6 - patTokens) * 0.35 * tempo;

    // Sanctuary color match bonus (can transfer final cube for free)
    if (p.sanctuary && !card.isWhisper && !card.isSpirit && p.sanctuary.colors.includes(card.nestColor)) {
      v += 1.6 * tempo;
    }

    if (difficulty === 'easy') v += Math.random() * 8;
    return v;
  }

  function pickCard(st, p, board, difficulty) {
    if (p.cards.length >= E.MAX_CARDS || st.turn.tookCard || st.turn.discardedCard) return -1;
    if (difficulty === 'easy' && Math.random() < 0.35) return -1;

    const tempo = estimateTempo(st, board, p.stacks);
    let best = -1, bestV = -Infinity;
    st.market.forEach((card, i) => {
      if (!card) return;
      const v = scoreMarketCard(st, board, p, p.stacks, p.caps, p.whispers, p.sanctuaryCell, card, tempo, difficulty);
      if (v > bestV) { bestV = v; best = i; }
    });

    // Only skip weak cards in the late game (low tempo) when hand already has active cards
    if (difficulty !== 'easy' && best >= 0 && tempo < 0.35 && p.cards.length >= 2 && bestV < 2.5) {
      return -1;
    }
    return best;
  }

  function placeCubes(st, board, useHeuristics) {
    const pi = st.current, p = st.players[pi];
    const placed = [];
    for (let guard = 0; guard < 40; guard++) {
      // First check if Sanctuary can free a final animal cube for instant completion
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
          const v = evaluate(st, board, p, p.stacks, caps, whispers, cards, p.done, nextActivated, p.sanctuaryCell, useHeuristics);
          if (!best || v > best.v) best = { slot, cell, v, name: e.card.name, emoji: e.card.emoji };
        }
      });
      if (!best) return placed;
      E.placeCube(st, best.slot, best.cell);
      placed.push(best);
    }
    return placed;
  }

  function pickSpirit(st, pi) {
    const p = st.players[pi];
    if (!p || !p.spiritChoices || p.spiritChoices.length < 2) return 0;
    const board = E.board(st);
    let best = 0, bestV = -Infinity;
    p.spiritChoices.forEach((sp, idx) => {
      const tokensNeeded = sp.cells.reduce((acc, cell) => acc + (cell.s === '*K' ? 2 : cell.s.length), 0);
      let v = 12 - tokensNeeded * 0.9;
      if (board.waterMode === 'islands' && sp.id === 'sp_turtle') v += 3;
      if (board.hasDry && (sp.id === 'sp_butterfly' || sp.id === 'sp_owl')) v += 2;
      if (v > bestV) { bestV = v; best = idx; }
    });
    return best;
  }

  function pickSanctuary(st, pi) {
    const p = st.players[pi];
    if (!p || !p.sanctuaryChoices || p.sanctuaryChoices.length < 2) return 0;
    let best = 0, bestV = -Infinity;
    p.sanctuaryChoices.forEach((sanc, idx) => {
      let v = 0;
      for (const set of st.display) {
        if (!set) continue;
        for (const c of set) if (sanc.colors.includes(c)) v += 1;
      }
      for (const card of st.market) {
        if (card && sanc.colors.includes(card.nestColor)) v += 1.5;
      }
      if (v > bestV) { bestV = v; best = idx; }
    });
    return best;
  }

  function playTurn(st) {
    const difficulty = st.opts.difficulty || 'normal';
    const useHeuristics = difficulty !== 'easy';
    const beamWidth = difficulty === 'easy' ? 2 : difficulty === 'hard' ? 14 : 5;
    const noise = difficulty === 'easy' ? 8 : difficulty === 'normal' ? 2.5 : 0;
    const p = st.players[st.current];
    const board = E.board(st);

    let tookName = '';
    // Pre-draft when hand is light (< 2 cards) or on Easy so early placements build toward drafted cards
    if (difficulty === 'easy' || p.cards.length < 2) {
      const ci = pickCard(st, p, board, difficulty);
      if (ci >= 0) {
        tookName = st.market[ci].name;
        E.takeCard(st, ci);
      }
    }

    let best = null;
    st.display.forEach((set, i) => {
      if (!set) return;
      const plan = planSet(st, board, p, set, beamWidth, noise, useHeuristics);
      if (plan && (!best || plan.value > best.plan.value)) best = { i, plan };
    });

    if (best) {
      E.takeSet(st, best.i);
      for (const mv of best.plan.moves) {
        const h = st.turn.hand.indexOf(mv.color);
        if (h >= 0) E.placeToken(st, h, mv.cell, mv.asSanctuary);
      }
    }

    const cubes = placeCubes(st, board, useHeuristics);

    // Normal & Hard: if we didn't draft before placing, draft now (also refills a just-completed 4th slot) and settle again
    if (difficulty !== 'easy' && !st.turn.tookCard) {
      const ci = pickCard(st, p, board, difficulty);
      if (ci >= 0) {
        tookName = st.market[ci].name;
        E.takeCard(st, ci);
        const extra = placeCubes(st, board, useHeuristics);
        for (const c of extra) cubes.push(c);
      }
    }

    const s = E.score(st, st.current);
    const parts = [`${p.name} placed ${best ? best.plan.moves.length : 0}`];
    if (tookName) parts.push(`took ${tookName}`);
    if (cubes.length) parts.push(`settled ${cubes.length}`);
    E.log(st, `${parts.join(', ')} · ${s.total} pts`);
  }

  G.AI = { playTurn, potential, planSet, pickSpirit, pickSanctuary };
})(typeof window !== 'undefined' ? window : globalThis);
