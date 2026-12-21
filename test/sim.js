// Melodies rules test suite + full simulations
// Usage: node test/sim.js [games]
const fs = require('fs'), path = require('path'), vm = require('vm');
for (const f of ['data.js', 'engine.js', 'ai.js'])
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), { filename: f });
const E = globalThis.Engine, AI = globalThis.AI, D = globalThis.Data;
const assert = require('assert');

// 1. Bag count = 120 & every animal portrait file exists on disk!
const totalTokens = Object.values(D.BAG).reduce((a, b) => a + b, 0);
assert.strictEqual(totalTokens, 120, 'Bag must have 120 wooden tokens');
for (const c of D.CREATURES.concat(D.WHISPERS)) {
  assert(fs.existsSync(path.join(__dirname, '..', c.art)), 'Missing portrait: ' + c.art);
}
// Every creature must have a unique habitat pattern under all 12 hex symmetries
{
  const rot = (q, r) => [-r, q + r];
  const seenPat = new Set();
  for (const c of D.CREATURES) {
    const base = c.cells.map((x) => [x.q, x.r]);
    const keys = [];
    for (const start of [base, base.map(([q, r]) => [r, q])]) {
      let offs = start;
      for (let k = 0; k < 6; k++) {
        keys.push(c.cells[0].s + '@' + offs.slice(1).map(([q, r], i) => `${q},${r}:${c.cells[i + 1].s}`).sort().join('|'));
        offs = offs.map(([q, r]) => rot(q, r));
      }
    }
    const canon = keys.sort()[0];
    assert(!seenPat.has(canon), 'Duplicate creature pattern: ' + c.name);
    seenPat.add(canon);
  }
}

// 2. Stacking rules
assert(E.canStack('', 'W') && !E.canStack('W', 'W'));
assert(E.canStack('', 'Y') && !E.canStack('Y', 'Y'));
assert(E.canStack('R', 'R') && E.canStack('RR', 'R') && !E.canStack('RRR', 'R'));
assert(E.canStack('T', 'T') && !E.canStack('TT', 'T'));
assert(E.canStack('', 'G') && E.canStack('T', 'G') && E.canStack('TT', 'G') && !E.canStack('G', 'G'));
assert(E.canStack('', 'K') && E.canStack('K', 'K') && E.canStack('T', 'K') && E.canStack('R', 'K'));
assert(!E.canStack('KK', 'K') && !E.canStack('TT', 'K') && !E.canStack('RR', 'K') && !E.canStack('W', 'K'));

// 3. Building wildcard (*K) + Mirrored chiral symmetry
assert(E.matchStack('KK', '*K') && E.matchStack('TK', '*K') && E.matchStack('RK', '*K'));
const chiralCard = { id: 'test_chiral', cells: [{ q: 0, r: 0, s: 'Y' }, { q: 1, r: 0, s: 'Y' }, { q: 1, r: 1, s: 'Y' }] };
const bA = E.getBoard('river');
const pMirror = { stacks: new Array(bA.n).fill(''), caps: new Array(bA.n).fill(null), sanctuaryCell: -1 };
pMirror.stacks[bA.idx(1, 1)] = 'Y';
pMirror.stacks[bA.idx(1, 2)] = 'Y';
pMirror.stacks[bA.idx(2, 2)] = 'Y';
assert(E.nestOK(pMirror, bA, chiralCard, bA.idx(1, 1)), 'Mirrored chiral pattern must be accepted');

// 4. Side A River & Side B Islands
assert.strictEqual(bA.n, 23);
const stA = new Array(bA.n).fill('');
stA[bA.idx(0, 0)] = 'W'; stA[bA.idx(1, 0)] = 'W'; stA[bA.idx(2, 0)] = 'W'; stA[bA.idx(3, 0)] = 'W';
assert.strictEqual(E.terrainScoreDetailed(bA, stA, -1, null).sc.water, 8);

const bB = E.getBoard('islands');
const stB = new Array(bB.n).fill('');
assert.strictEqual(E.terrainScoreDetailed(bB, stB, -1, null).sc.water, 5);
stB[bB.idx(1, 0)] = 'W'; stB[bB.idx(0, 1)] = 'W';
assert.strictEqual(E.terrainScoreDetailed(bB, stB, -1, null).sc.water, 10);

// 5. Side C Grand Plaza (22 cells, center blocked, Buildings score 8 pts with 4+ neighbor colors)
const bC = E.getBoard('plaza');
assert.strictEqual(bC.n, 22);
assert.strictEqual(bC.idx(1, 2), -1, 'Center plaza hex must be removed');
const stC = new Array(bC.n).fill('');
stC[bC.idx(1, 1)] = 'TK';
stC[bC.idx(2, 1)] = 'W'; stC[bC.idx(0, 1)] = 'Y'; stC[bC.idx(1, 0)] = 'G';
assert.strictEqual(E.terrainScoreDetailed(bC, stC, -1, null).sc.building, 0, 'Side C requires 4 neighbor colors');
stC[bC.idx(2, 0)] = 'R';
assert.strictEqual(E.terrainScoreDetailed(bC, stC, -1, null).sc.building, 8, 'Side C 4-color building scores 8');

// 6. Side D Sunlit Drylands (unirrigated dry tree = 0, irrigated dry tree = 2/4/8, irrigated field = 6)
const bD = E.getBoard('drylands');
const stD = new Array(bD.n).fill('');
const dryIdx = bD.idx(0, 0);
assert(bD.dry[dryIdx], '(0,0) should be a dry cell on Side D');
stD[dryIdx] = 'TTG';
assert.strictEqual(E.terrainScoreDetailed(bD, stD, -1, null).sc.tree, 0, 'Unirrigated dry tree scores 0');
stD[bD.idx(1, 0)] = 'W'; // Irrigates (0,0)!
assert.strictEqual(E.terrainScoreDetailed(bD, stD, -1, null).sc.tree, 8, 'Irrigated height-3 tree scores 8 on Side D');

// 7. Whispers module (2 pts alone, 5 pts shared with Animal cube)
const stWh = E.newGame({ bots: 0, board: 'river', whispers: true, sanctuaries: true, spirits: true });
E.chooseSpirit(stWh, 0, 0);
E.chooseSanctuary(stWh, 0, 0);
const p0 = stWh.players[0];
p0.stacks[0] = 'W'; p0.stacks[1] = 'G';
p0.caps[0] = { emoji: '🐸', spirit: false, name: 'Frog' };
p0.whispers[0] = { emoji: '🔮', name: 'Mist Whisper' }; // Shared -> 5 pts
p0.whispers[1] = { emoji: '🔮', name: 'Mist Whisper' }; // Alone -> 2 pts
assert.strictEqual(E.score(stWh, 0).whispers, 7, 'Whispers should score 5 (shared) + 2 (alone) = 7');

// 8. Sanctuary Pillar (4 tokens: 2 of each color -> +3 per matching neighbor + free final animal cube + undo)
const sanc = p0.sanctuary;
const [sc0, sc1] = sanc.colors;
const scCell = bA.idx(1, 1);
p0.sanctuaryCell = scCell;
p0.stacks[scCell] = sc0 + sc1 + sc0 + sc1; // height 4 completed pillar
assert(E.isSanctuaryDone(p0));
const nbr0 = bA.nbrs[scCell][0];
const nbr1 = bA.nbrs[scCell][1];
p0.stacks[nbr0] = sc0;
p0.stacks[nbr1] = sc1;
assert(E.score(stWh, 0).sanctuary >= 6, 'Completed sanctuary scores +3 per matching neighbor');

// Test freeing an animal with 1 cube left whose nestColor matches Sanctuary
const matchingAnimal = D.CREATURES.find((c) => c.nestColor === sc0);
p0.cards.push({ card: matchingAnimal, placed: matchingAnimal.pts.length - 1 });
const slotIdx = p0.cards.length - 1;
assert(E.canFreeToSanctuary(stWh, 0, slotIdx), 'Should allow freeing final animal cube to matching Sanctuary');
assert(E.freeAnimalToSanctuary(stWh, slotIdx));
assert.strictEqual(p0.sanctuaryCubes.length, 1);
assert(E.undo(stWh), 'Undo sanctuary free must work');
assert.strictEqual(p0.sanctuaryCubes.length, 0);

// Serialization v3 round-trip
const savedStr = E.serialize(stWh);
const restored = E.deserialize(savedStr);
assert.strictEqual(restored.players[0].sanctuary.id, sanc.id);
assert.strictEqual(restored.players[0].whispers[0].name, 'Mist Whisper');

console.log('✓ All Melodies unit assertions & 45 portrait checks passed!');

// 9. Full headless simulations across all boards & optional modules
// Seeded Daily determinism & serialization
{
  const cfg = E.dailyConfig('2026-12-21');
  const d1 = E.newGame(cfg);
  const d2 = E.newGame(E.dailyConfig('2026-12-21'));
  assert(d1.daily === '2026-12-21', 'daily tag should be set');
  assert(JSON.stringify(d1.bag) === JSON.stringify(d2.bag), 'daily bag should be deterministic');
  assert(JSON.stringify(d1.display) === JSON.stringify(d2.display), 'daily display should be deterministic');
  assert(JSON.stringify(d1.market.map(c => c.id)) === JSON.stringify(d2.market.map(c => c.id)), 'daily market should be deterministic');
  const d3 = E.newGame(E.dailyConfig('2026-12-22'));
  assert(JSON.stringify(d1.bag) !== JSON.stringify(d3.bag), 'different dates should yield different bags');
  const roundtrip = E.deserialize(E.serialize(d1));
  assert(roundtrip.daily === '2026-12-21', 'serialize/deserialize should preserve daily tag');

  const lg = E.newGame({ bots: 1, board: 'river_large' });
  assert(E.board(lg).n === 60, 'river_large should have 60 spaces');
  const lgTokens = lg.bag.length + lg.display.reduce((a, s) => a + s.length, 0);
  assert(lgTokens === 312, `river_large should scale bag to 312 tokens (got ${lgTokens})`);
}

const games = +process.argv[2] || 6;
const t0 = Date.now();
const boardIds = ['river', 'islands', 'plaza', 'drylands', 'valley', 'archipelago'];
for (let g = 0; g < games; g++) {
  const isSolo = g === 0;
  const opts = {
    bots: isSolo ? 0 : 2,
    difficulty: ['easy', 'normal', 'hard'][g % 3],
    board: boardIds[g % boardIds.length],
    moonlit: g % 2 === 1,
    spirits: g % 2 === 0,
    sanctuaries: true,
    whispers: true,
  };
  const st = E.newGame(opts);
  st.players.forEach((p, i) => {
    if (p.spiritChoices) E.chooseSpirit(st, i, 0);
    if (p.sanctuaryChoices) E.chooseSanctuary(st, i, 0);
  });
  let turns = 0;
  while (!st.over) {
    AI.playTurn(st);
    assert(E.canEndTurn(st), 'bot left turn unfinished');
    E.endTurn(st);
    if (++turns > 400) throw new Error('game did not end');
  }
  const scores = st.players.map((p, i) => E.score(st, i));
  console.log(`game ${g} (${isSolo ? 'SOLO' : opts.difficulty}, ${opts.board}): rounds=${st.round} ` +
    scores.map((s, i) => `${st.players[i].name}=${s.total}[t${s.terrain}/a${s.animals}/w${s.whispers}/sc${s.sanctuary}/sp${s.spirit}]`).join(' '));
}
console.log(`ok, ${((Date.now() - t0) / games / 1000).toFixed(2)}s per game`);
