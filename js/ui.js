// Melodies: 2.5D tabletop renderer
(function (G) {
  'use strict';
  const D = G.Data, E = G.Engine, AI = G.AI, FX = G.AudioFX;
  const SQ3 = Math.sqrt(3);
  const SAVE_KEY = 'melodies_save_v3';
  const STATS_KEY = 'melodies_stats_v2';
  const ISLAND_COLORS = ['#fef3c7', '#dcfce7', '#fce7f3', '#e0e7ff', '#ffedd5', '#f3e8ff', '#ecfccb'];

  let st = null;
  let sel = { hand: 0, cardSlot: null, placeSanctuary: false };
  let activeLens = null;
  let hoverCard = null;
  let hoverCell = null;
  let anim = { cell: -1, kind: null };
  let busy = false;
  let fastBots = false;
  let recordedEnd = false;

  const $ = (id) => document.getElementById(id);

  function flashDelta(delta, extra) {
    if (!delta && !extra) return;
    const wrap = $('boardwrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'score-float';
    el.textContent = extra ? `${delta > 0 ? '+' + delta + ' · ' : ''}${extra}` : `+${delta}`;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  let toastTimer = null;
  function showToast(msg, opts) {
    const el = $('toast');
    if (!el || !msg) return;
    opts = opts || {};
    clearTimeout(toastTimer);
    el.textContent = msg;
    el.classList.toggle('final', !!opts.final);
    el.classList.add('show');
    toastTimer = setTimeout(() => el.classList.remove('show'), opts.ms || 1500);
  }

  // ---------- 2.5D SVG Geometry & Icons ----------
  function hexPts(x, y, s) {
    const p = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 180 * (60 * i - 30);
      p.push((x + s * Math.cos(a)).toFixed(1) + ',' + (y + s * Math.sin(a)).toFixed(1));
    }
    return p.join(' ');
  }
  function pos(q, r, s) { return [s * SQ3 * (q + r / 2), s * 1.5 * r]; }

  function sunSVG(filled) {
    const col = filled ? '#d99b26' : '#d5ccb8';
    return `<svg viewBox="0 0 20 20" width="18" height="18" style="vertical-align:-3px;margin-right:2px"><circle cx="10" cy="10" r="4.5" fill="${col}"/>${filled ? '<g stroke="#d99b26" stroke-width="1.6" stroke-linecap="round"><path d="M10 1.8v2.2M10 16v2.2M1.8 10H4M16 10h2.2M4.2 4.2l1.6 1.6M14.2 14.2l1.6 1.6M15.8 4.2l-1.6 1.6M5.8 14.2l-1.6 1.6"/></g>' : ''}</svg>`;
  }

  function sunsHTML(n) {
    if (!n) return sunSVG(false);
    let out = '';
    for (let i = 0; i < Math.min(n, 8); i++) out += sunSVG(true);
    return out;
  }

  function tokenEmblem(color, cx, cy, r) {
    const tk = D.TOKENS[color];
    const col = tk.dark;
    const sw = Math.max(1.1, r * 0.14);
    switch (color) {
      case 'W':
        return `<path d="M${(cx - r * 0.48).toFixed(1)},${(cy - r * 0.14).toFixed(1)} q${(r * 0.24).toFixed(1)},${(-r * 0.22).toFixed(1)} ${(r * 0.48).toFixed(1)},0 t${(r * 0.48).toFixed(1)},0 M${(cx - r * 0.42).toFixed(1)},${(cy + r * 0.2).toFixed(1)} q${(r * 0.21).toFixed(1)},${(-r * 0.2).toFixed(1)} ${(r * 0.42).toFixed(1)},0 t${(r * 0.42).toFixed(1)},0" fill="none" stroke="${col}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" class="glyph-icon"/>`;
      case 'Y':
        return `<g stroke="${col}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" fill="none" class="glyph-icon">
          <path d="M${cx.toFixed(1)},${(cy + r * 0.42).toFixed(1)} L${cx.toFixed(1)},${(cy - r * 0.36).toFixed(1)}"/>
          <path d="M${(cx - r * 0.26).toFixed(1)},${(cy + r * 0.12).toFixed(1)} L${cx.toFixed(1)},${(cy - r * 0.12).toFixed(1)} L${(cx + r * 0.26).toFixed(1)},${(cy + r * 0.12).toFixed(1)}"/>
          <path d="M${(cx - r * 0.22).toFixed(1)},${(cy - r * 0.12).toFixed(1)} L${cx.toFixed(1)},${(cy - r * 0.34).toFixed(1)} L${(cx + r * 0.22).toFixed(1)},${(cy - r * 0.12).toFixed(1)}"/>
        </g>`;
      case 'R':
        return `<path d="M${(cx - r * 0.48).toFixed(1)},${(cy + r * 0.32).toFixed(1)} L${(cx - r * 0.08).toFixed(1)},${(cy - r * 0.36).toFixed(1)} L${(cx + r * 0.12).toFixed(1)},${(cy + r * 0.02).toFixed(1)} L${(cx + r * 0.26).toFixed(1)},${(cy - r * 0.16).toFixed(1)} L${(cx + r * 0.5).toFixed(1)},${(cy + r * 0.32).toFixed(1)} Z" fill="${col}" fill-opacity="0.28" stroke="${col}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round" class="glyph-icon"/>`;
      case 'T':
        return `<g fill="none" stroke="${col}" stroke-width="${(sw * 0.9).toFixed(1)}" class="glyph-icon">
          <ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(r * 0.46).toFixed(1)}" ry="${(r * 0.32).toFixed(1)}"/>
          <ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(r * 0.22).toFixed(1)}" ry="${(r * 0.15).toFixed(1)}"/>
        </g>`;
      case 'G':
        return `<path d="M${(cx - r * 0.36).toFixed(1)},${(cy + r * 0.32).toFixed(1)} C${(cx - r * 0.42).toFixed(1)},${(cy - r * 0.28).toFixed(1)} ${(cx + r * 0.18).toFixed(1)},${(cy - r * 0.44).toFixed(1)} ${(cx + r * 0.42).toFixed(1)},${(cy - r * 0.32).toFixed(1)} C${(cx + r * 0.36).toFixed(1)},${(cy + r * 0.22).toFixed(1)} ${(cx - r * 0.06).toFixed(1)},${(cy + r * 0.38).toFixed(1)} ${(cx - r * 0.36).toFixed(1)},${(cy + r * 0.32).toFixed(1)} Z M${(cx - r * 0.3).toFixed(1)},${(cy + r * 0.26).toFixed(1)} L${(cx + r * 0.22).toFixed(1)},${(cy - r * 0.18).toFixed(1)}" fill="${col}" fill-opacity="0.25" stroke="${col}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" class="glyph-icon"/>`;
      case 'K':
        return `<path d="M${(cx - r * 0.44).toFixed(1)},${(cy + r * 0.02).toFixed(1)} L${cx.toFixed(1)},${(cy - r * 0.38).toFixed(1)} L${(cx + r * 0.44).toFixed(1)},${(cy + r * 0.02).toFixed(1)} M${(cx - r * 0.32).toFixed(1)},${(cy - r * 0.04).toFixed(1)} L${(cx - r * 0.32).toFixed(1)},${(cy + r * 0.34).toFixed(1)} L${(cx + r * 0.32).toFixed(1)},${(cy + r * 0.34).toFixed(1)} L${(cx + r * 0.32).toFixed(1)},${(cy - r * 0.04).toFixed(1)}" fill="${col}" fill-opacity="0.22" stroke="${col}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" class="glyph-icon"/>`;
      default:
        return '';
    }
  }

  function woodenDiscSVG(x, y, r, color, showEmblem, isWildBase) {
    const rx = r * 0.86, ry = r * 0.66, h = r * 0.36;
    const fillTop = isWildBase ? '#d6c8b4' : D.TOKENS[color].top;
    const fillMid = isWildBase ? '#b0a089' : D.TOKENS[color].fill;
    const fillSide = isWildBase ? '#877863' : D.TOKENS[color].side;
    const strokeCol = isWildBase ? '#5a4e3e' : D.TOKENS[color].dark;
    const sw = Math.max(0.8, r * 0.045);

    // Ambient + crisp contact shadow
    let out = `<ellipse cx="${(x + r * 0.04).toFixed(1)}" cy="${(y + h + ry * 0.16).toFixed(1)}" rx="${(rx * 1.08).toFixed(1)}" ry="${(ry * 1.06).toFixed(1)}" fill="rgba(26,18,10,0.16)"/>`;
    out += `<ellipse cx="${x.toFixed(1)}" cy="${(y + h * 0.82).toFixed(1)}" rx="${(rx * 1.01).toFixed(1)}" ry="${(ry * 1.01).toFixed(1)}" fill="rgba(26,18,10,0.22)"/>`;

    // Cylindrical side wall + directional light/shadow bevel
    out += `<path d="M${(x - rx).toFixed(1)},${y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,0 ${(x + rx).toFixed(1)},${y.toFixed(1)} L${(x + rx).toFixed(1)},${(y + h).toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,1 ${(x - rx).toFixed(1)},${(y + h).toFixed(1)} Z" fill="${fillSide}" stroke="${strokeCol}" stroke-width="${sw.toFixed(1)}"/>`;
    out += `<path d="M${x.toFixed(1)},${(y + ry).toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,0 ${(x + rx).toFixed(1)},${y.toFixed(1)} L${(x + rx).toFixed(1)},${(y + h).toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,1 ${x.toFixed(1)},${(y + ry + h).toFixed(1)} Z" fill="rgba(18,12,6,0.18)"/>`;
    out += `<path d="M${(x - rx).toFixed(1)},${y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,0 ${(x - rx * 0.18).toFixed(1)},${(y + ry * 0.98).toFixed(1)} L${(x - rx * 0.18).toFixed(1)},${(y + ry * 0.98 + h).toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,1 ${(x - rx).toFixed(1)},${(y + h).toFixed(1)} Z" fill="rgba(255,255,255,0.14)"/>`;

    // Upper face + warm top-left sheen + lacquered rim highlight
    out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${fillMid}" stroke="${strokeCol}" stroke-width="${sw.toFixed(1)}"/>`;
    out += `<ellipse cx="${(x - rx * 0.1).toFixed(1)}" cy="${(y - ry * 0.12).toFixed(1)}" rx="${(rx * 0.76).toFixed(1)}" ry="${(ry * 0.7).toFixed(1)}" fill="${fillTop}" fill-opacity="0.62"/>`;
    out += `<path d="M${(x - rx * 0.84).toFixed(1)},${(y + ry * 0.15).toFixed(1)} A${(rx * 0.86).toFixed(1)},${(ry * 0.84).toFixed(1)} 0 0,1 ${(x + rx * 0.72).toFixed(1)},${(y - ry * 0.42).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="${Math.max(0.7, r * 0.055).toFixed(1)}" stroke-linecap="round"/>`;

    if (showEmblem && !isWildBase) {
      out += `<g opacity="0.28" transform="translate(0, ${(r * 0.045).toFixed(1)})">${tokenEmblem(color, x, y, rx * 0.84).replace(/stroke="[^"]+"/g, 'stroke="#ffffff"').replace(/fill="[^"]+"/g, 'fill="none"')}</g>`;
      out += tokenEmblem(color, x, y, rx * 0.84);
    } else if (isWildBase) {
      out += `<text x="${x.toFixed(1)}" y="${(y + r * 0.18).toFixed(1)}" text-anchor="middle" font-size="${(r * 0.52).toFixed(1)}" font-weight="700" fill="#4f4335">?</text>`;
    }
    return out;
  }

  // Translucent frosted-acrylic 3D cube (Amber Animal / Crystal Spirit / Amethyst Whisper)
  function cubeCapSVG(x, y, s, cap, kind) {
    const r = s * (kind === 'dual' ? 0.3 : 0.36);
    const isSp = kind === 'spirit' || (cap && cap.spirit);
    const isWh = kind === 'whisper';
    const topC = isWh ? '#edd9ff' : (isSp ? '#b8f7fc' : '#ffe18a');
    const leftC = isWh ? '#a86ee3' : (isSp ? '#4cc5d1' : '#e89d28');
    const rightC = isWh ? '#7238ad' : (isSp ? '#288996' : '#bd700f');
    const stroke = isWh ? '#471d73' : (isSp ? '#165863' : '#784205');

    const cx = x, cy = y - r * 0.52;
    const dx = r * 0.88, dy = r * 0.46, h = r * 0.88;
    let out = `<g class="glyph-icon">`;
    out += `<ellipse cx="${(cx + r * 0.06).toFixed(1)}" cy="${(cy + h + dy * 0.46).toFixed(1)}" rx="${(dx * 0.96).toFixed(1)}" ry="${(dy * 0.9).toFixed(1)}" fill="rgba(22,15,8,0.28)"/>`;
    out += `<polygon points="${(cx - dx).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + dy).toFixed(1)} ${cx.toFixed(1)},${(cy + dy + h).toFixed(1)} ${(cx - dx).toFixed(1)},${(cy + h).toFixed(1)}" fill="${leftC}" fill-opacity="0.92" stroke="${stroke}" stroke-width="1"/>`;
    out += `<polygon points="${(cx + dx).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + dy).toFixed(1)} ${cx.toFixed(1)},${(cy + dy + h).toFixed(1)} ${(cx + dx).toFixed(1)},${(cy + h).toFixed(1)}" fill="${rightC}" fill-opacity="0.94" stroke="${stroke}" stroke-width="1"/>`;
    out += `<polygon points="${cx.toFixed(1)},${(cy - dy).toFixed(1)} ${(cx + dx).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + dy).toFixed(1)} ${(cx - dx).toFixed(1)},${cy.toFixed(1)}" fill="${topC}" fill-opacity="0.96" stroke="${stroke}" stroke-width="1"/>`;
    // Inner acrylic refraction + top-ridge specular gleam
    out += `<polygon points="${(cx - dx * 0.72).toFixed(1)},${(cy + h * 0.16).toFixed(1)} ${(cx - dx * 0.18).toFixed(1)},${(cy + dy * 0.65 + h * 0.16).toFixed(1)} ${(cx - dx * 0.18).toFixed(1)},${(cy + dy * 0.65 + h * 0.68).toFixed(1)} ${(cx - dx * 0.72).toFixed(1)},${(cy + h * 0.68).toFixed(1)}" fill="#fff" fill-opacity="0.18"/>`;
    out += `<polygon points="${cx.toFixed(1)},${(cy - dy * 0.68).toFixed(1)} ${(cx + dx * 0.46).toFixed(1)},${(cy - dy * 0.12).toFixed(1)} ${cx.toFixed(1)},${(cy + dy * 0.22).toFixed(1)} ${(cx - dx * 0.46).toFixed(1)},${(cy - dy * 0.12).toFixed(1)}" fill="#fff" fill-opacity="0.46"/>`;
    out += `<polyline points="${(cx - dx * 0.82).toFixed(1)},${(cy - dy * 0.08).toFixed(1)} ${cx.toFixed(1)},${(cy - dy * 0.86).toFixed(1)} ${(cx + dx * 0.82).toFixed(1)},${(cy - dy * 0.08).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="0.65" stroke-width="0.9" stroke-linecap="round"/>`;
    out += `</g>`;
    return out;
  }

  function sanctuaryCapSVG(x, y, s) {
    const r = s * 0.34;
    return `<g class="glyph-icon">
      <polygon points="${x.toFixed(1)},${(y - r * 1.1).toFixed(1)} ${(x + r).toFixed(1)},${(y - r * 0.2).toFixed(1)} ${x.toFixed(1)},${(y + r * 0.35).toFixed(1)} ${(x - r).toFixed(1)},${(y - r * 0.2).toFixed(1)}" fill="#f6c445" stroke="#855606" stroke-width="1.2"/>
      <polygon points="${x.toFixed(1)},${(y - r * 0.92).toFixed(1)} ${(x + r * 0.55).toFixed(1)},${(y - r * 0.25).toFixed(1)} ${x.toFixed(1)},${(y - r * 0.02).toFixed(1)} ${(x - r * 0.55).toFixed(1)},${(y - r * 0.25).toFixed(1)}" fill="#fff3c4" fill-opacity="0.72"/>
      <circle cx="${x.toFixed(1)}" cy="${(y - r * 0.35).toFixed(1)}" r="${(r * 0.2).toFixed(1)}" fill="#fffdf2"/>
    </g>`;
  }

  function stackSVG(x, y, s, stack, opts) {
    opts = opts || {};
    const lift = s * 0.25;
    const baseFill = opts.islandColor ? `style="fill:${opts.islandColor}"` : '';
    let out = `<polygon points="${hexPts(x, y, s * 0.96)}" class="cell-base${opts.cls ? ' ' + opts.cls : ''}" ${baseFill}/>`;

    // Subtle recessed inner bevel on empty board cells (skip on mini card patterns)
    if (!stack && s >= 22) {
      out += `<polygon points="${hexPts(x, y, s * 0.85)}" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="0.9" class="glyph-icon"/>`;
    }

    if (opts.isDry && !stack) {
      const sr = s * 0.16;
      out += `<g stroke="#b07c2e" stroke-width="1.25" stroke-linecap="round" fill="none" opacity="0.58" class="glyph-icon">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${sr.toFixed(1)}"/>
        <path d="M${x.toFixed(1)},${(y - sr * 1.7).toFixed(1)} v${(sr * 0.42).toFixed(1)} M${x.toFixed(1)},${(y + sr * 1.28).toFixed(1)} v${(sr * 0.42).toFixed(1)} M${(x - sr * 1.7).toFixed(1)},${y.toFixed(1)} h${(sr * 0.42).toFixed(1)} M${(x + sr * 1.28).toFixed(1)},${y.toFixed(1)} h${(sr * 0.42).toFixed(1)}"/>
      </g>`;
    } else if (opts.isIrrigated && !stack) {
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.17).toFixed(1)}" fill="none" stroke="#4c9ac4" stroke-width="1.2" stroke-dasharray="2.2 2" opacity="0.52" class="glyph-icon"/>`;
    }

    const tokens = stack === '*K' ? ['*', 'K'] : stack.split('');
    for (let i = 0; i < tokens.length; i++) {
      const c = tokens[i];
      const ty = y - s * 0.08 - i * lift;
      const isTop = i === tokens.length - 1;
      const disc = woodenDiscSVG(x, ty, s * 0.72, c === '*' ? 'K' : c, isTop, c === '*');
      out += (isTop && opts.animToken) ? `<g class="anim-drop">${disc}</g>` : disc;
    }

    if (opts.ghost) {
      const ty = y - s * 0.08 - tokens.length * lift;
      out += `<g class="ghost-token">${woodenDiscSVG(x, ty, s * 0.72, opts.ghost, true, false)}</g>`;
    }

    if (tokens.length > 1 && !opts.noHeight) {
      const ty = y - s * 0.08 - (tokens.length - 1) * lift;
      out += `<text x="${(x + s * 0.54).toFixed(1)}" y="${(ty - s * 0.22).toFixed(1)}" class="hnum" font-size="${(s * 0.33).toFixed(1)}">${tokens.length}</text>`;
    }

    if (opts.isSanctuary && tokens.length === 4) {
      const ty = y - s * 0.08 - 3 * lift - s * 0.22;
      out += sanctuaryCapSVG(x, ty, s);
    }

    const topY = y - s * 0.08 - Math.max(0, tokens.length - 1) * lift - s * 0.14;
    let cubeSVG = '';
    if (opts.cap && opts.whisper) {
      cubeSVG = cubeCapSVG(x - s * 0.22, topY, s, opts.cap, 'dual') + cubeCapSVG(x + s * 0.22, topY, s, opts.whisper, 'whisper');
    } else if (opts.cap) {
      cubeSVG = cubeCapSVG(x, topY, s, opts.cap, opts.cap.spirit ? 'spirit' : 'animal');
    } else if (opts.whisper) {
      cubeSVG = cubeCapSVG(x, topY, s, opts.whisper, 'whisper');
    }
    if (cubeSVG) out += opts.animCube ? `<g class="anim-cube">${cubeSVG}</g>` : cubeSVG;

    if (opts.nest) {
      const ty = y - s * 0.08 - Math.max(0, tokens.length - 1) * lift;
      const fill = opts.isWhisper ? '#b77ff0' : (opts.isSpirit ? '#54d9e6' : '#f7be4f');
      const stroke = opts.isWhisper ? '#4c1d7a' : (opts.isSpirit ? '#145a63' : '#7a4506');
      out += `<circle cx="${x.toFixed(1)}" cy="${(ty - s * 0.22).toFixed(1)}" r="${(s * 0.3).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>`;
      out += `<circle cx="${(x - s * 0.08).toFixed(1)}" cy="${(ty - s * 0.29).toFixed(1)}" r="${(s * 0.08).toFixed(1)}" fill="#fff" fill-opacity="0.82"/>`;
    }
    return out;
  }

  function tokenChip(c, extra) {
    return `<svg viewBox="-22 -22 44 44" class="chip ${extra || ''}">${woodenDiscSVG(0, -3, 19, c, true, false)}</svg>`;
  }

  function patternSVG(card) {
    const s = 13.5;
    const xy = card.cells.map((c) => pos(c.q, c.r, s));
    const xs = xy.map((v) => v[0]), ys = xy.map((v) => v[1]);
    const minX = Math.min(...xs) - s * 1.4, minY = Math.min(...ys) - s * 2.1;
    const w = Math.max(...xs) - minX + s * 1.4, h = Math.max(...ys) - minY + s * 1.3;
    const order = card.cells.map((c, i) => i).sort((a, b) => xy[a][1] - xy[b][1]);
    let out = `<svg viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" class="pattern">`;
    for (const i of order) {
      out += stackSVG(xy[i][0], xy[i][1], s, card.cells[i].s, { nest: i === 0, isSpirit: card.isSpirit, isWhisper: card.isWhisper });
    }
    return out + '</svg>';
  }

  // ---------- Board SVG Renderer ----------
  function boardSVG(p, s, interactive, lens) {
    const b = E.board(st);
    const xy = b.cells.map((c) => pos(c.q, c.r, s));
    const xs = xy.map((v) => v[0]), ys = xy.map((v) => v[1]);
    const padX = s * 1.04, padTop = s * 1.15, padBot = s * 0.96;
    const minX = Math.min(...xs) - padX, minY = Math.min(...ys) - padTop;
    const w = Math.max(...xs) - minX + padX, h = Math.max(...ys) - minY + padBot;

    let legal = new Set(), nests = new Set(), patCells = new Set();
    let ghostColor = null;

    if (interactive && isHumanTurn()) {
      if (sel.cardSlot !== null) nests = new Set(E.nestCells(st, 0, sel.cardSlot));
      else if (st.turn.hand.length) {
        ghostColor = st.turn.hand[sel.hand] || st.turn.hand[0];
        legal = new Set(E.legalCells(st, 0, ghostColor, sel.placeSanctuary));
      }
    }

    if (interactive && hoverCard) {
      E.matchingPlacements(p, b, hoverCard).forEach((pl) => pl.cells.forEach((ci) => patCells.add(ci)));
    }

    const sc = E.score(st, st.players.indexOf(p));
    const lensHit = new Set(), lensDead = new Set();
    const islandColorMap = {};
    let riverPath = null;

    if (lens && sc.highlights) {
      if (lens === 'water') {
        if (b.waterMode === 'islands') {
          sc.highlights.islands.forEach((grp, idx) => {
            const col = ISLAND_COLORS[idx % ISLAND_COLORS.length];
            grp.forEach((ci) => { islandColorMap[ci] = col; });
          });
        } else {
          riverPath = sc.highlights.water;
          riverPath.forEach((ci) => lensHit.add(ci));
        }
      } else if (lens === 'field') {
        sc.highlights.field.forEach((ci) => lensHit.add(ci));
        sc.highlights.fieldDead.forEach((ci) => lensDead.add(ci));
      } else if (lens === 'mountain') {
        sc.highlights.mountain.forEach((ci) => lensHit.add(ci));
        sc.highlights.mountainDead.forEach((ci) => lensDead.add(ci));
      } else if (lens === 'tree') {
        sc.highlights.tree.forEach((ci) => lensHit.add(ci));
        (sc.highlights.treeDead || []).forEach((ci) => lensDead.add(ci));
      } else if (lens === 'building') {
        sc.highlights.building.forEach((ci) => lensHit.add(ci));
        sc.highlights.buildingDead.forEach((ci) => lensDead.add(ci));
      } else if (lens === 'sanctuary') {
        (sc.highlights.sanctuary || []).forEach((ci) => lensHit.add(ci));
      }
    }

    const order = b.cells.map((c, i) => i).sort((a, c) => xy[a][1] - xy[c][1]);
    let out = `<svg viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" class="board">`;

    if (b.buildingRule === 'plaza4') {
      const [px, py] = pos(1, 2, s);
      const pr = s * 0.62;
      out += `<g class="glyph-icon" opacity="0.65">
        <polygon points="${hexPts(px, py, s * 0.88)}" fill="rgba(140,104,84,0.18)" stroke="rgba(130,94,74,0.48)" stroke-width="1.3"/>
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(pr * 0.72).toFixed(1)}" fill="none" stroke="rgba(120,86,66,0.5)" stroke-width="1.2"/>
        <polygon points="${px.toFixed(1)},${(py - pr * 0.56).toFixed(1)} ${(px + pr * 0.16).toFixed(1)},${(py - pr * 0.16).toFixed(1)} ${(px + pr * 0.56).toFixed(1)},${py.toFixed(1)} ${(px + pr * 0.16).toFixed(1)},${(py + pr * 0.16).toFixed(1)} ${px.toFixed(1)},${(py + pr * 0.56).toFixed(1)} ${(px - pr * 0.16).toFixed(1)},${(py + pr * 0.16).toFixed(1)} ${(px - pr * 0.56).toFixed(1)},${py.toFixed(1)} ${(px - pr * 0.16).toFixed(1)},${(py - pr * 0.16).toFixed(1)}" fill="rgba(130,94,74,0.34)"/>
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(pr * 0.14).toFixed(1)}" fill="#f6efe6" stroke="rgba(120,86,66,0.55)" stroke-width="1"/>
      </g>`;
    }

    for (const i of order) {
      const hasAdjWater = b.nbrs[i].some((n) => n !== p.sanctuaryCell && p.stacks[n] === 'W');
      const isDryUnirrigated = b.hasDry && b.dry[i] && !hasAdjWater;
      const isDryIrrigated = b.hasDry && b.dry[i] && hasAdjWater;
      const isSancCell = i === p.sanctuaryCell;
      const classes = [];
      if (lensHit.has(i)) classes.push('lens-hit');
      else if (lensDead.has(i)) classes.push('lens-dead');
      else if (nests.has(i)) classes.push('nestok');
      else if (isSancCell) classes.push('sanc-cell');
      else if (patCells.has(i)) classes.push('pat-hint');
      else if (legal.has(i)) classes.push('legal');
      else if (isDryUnirrigated) classes.push('dry');
      if (p.lastCells.includes(i)) classes.push('recent');

      const showGhost = interactive && hoverCell === i && legal.has(i) && ghostColor;
      out += `<g data-cell="${i}" class="${interactive ? 'clickable' : ''}">` +
        stackSVG(xy[i][0], xy[i][1], s, p.stacks[i], {
          cls: classes.join(' '),
          cap: p.caps[i],
          whisper: p.whispers ? p.whispers[i] : null,
          ghost: showGhost ? ghostColor : null,
          islandColor: islandColorMap[i] || null,
          isDry: isDryUnirrigated,
          isIrrigated: isDryIrrigated,
          isSanctuary: isSancCell,
          animToken: interactive && anim.cell === i && anim.kind === 'token',
          animCube: interactive && anim.cell === i && anim.kind === 'cube',
        }) + '</g>';
    }

    if (riverPath && riverPath.length >= 2) {
      const pts = riverPath.map((ci) => `${xy[ci][0].toFixed(1)},${(xy[ci][1] - s * 0.08).toFixed(1)}`).join(' ');
      out += `<polyline points="${pts}" fill="none" stroke="#1864ab" stroke-width="${(s * 0.22).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.55" pointer-events="none"/>`;
      out += `<polyline points="${pts}" fill="none" stroke="#74c0fc" stroke-width="${(s * 0.1).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.95" pointer-events="none"/>`;
    }

    return out + '</svg>';
  }

  // ---------- Card HTML ----------
  function cardHTML(card, placed, attrs, cls, extraTopHTML, extraFootHTML) {
    const imgSrc = card.art || (card.isSpirit ? 'assets/spirit_aura.jpg' : `assets/biome_${card.biome || 'forest'}.jpg`);
    let trackHTML = '';
    if (card.isSpirit) {
      trackHTML = `<div class="spirit-rule">${card.text}</div>
        <div class="track"><span class="pt spirit-cube">${placed ? 'Active' : '1 Cube'}</span></div>`;
    } else if (card.isWhisper) {
      trackHTML = `<div class="track">` + card.pts.map((_, i) => {
        const done = i < placed;
        return `<span class="pt ${done ? 'on' : 'whisper-cube'}">${done ? '✓' : '·'}</span>`;
      }).join('') + `</div>`;
    } else {
      trackHTML = `<div class="track">` + card.pts.map((v, i) => {
        const uncovered = i < placed;
        return `<span class="pt ${uncovered ? 'on' : 'cube'}">${v}</span>`;
      }).join('') + `</div>`;
    }

    const badge = card.isSpirit
      ? '<span class="spirit-badge">Spirit</span>'
      : (card.isWhisper ? '<span class="whisper-badge">Whisper</span>'
        : (card.set === 'moon' ? '<span class="moon-badge">Moonlit</span>' : ''));

    return `<div class="card ${cls || ''}" ${attrs || ''}>
      ${extraTopHTML || ''}
      <div class="card-art">
        <img src="${imgSrc}" alt="${card.name}" class="card-art-img">
        ${badge}
        <div class="card-title"><span>${card.name}</span></div>
      </div>
      <div class="card-body">
        ${patternSVG(card)}
        ${trackHTML}
        ${extraFootHTML || ''}
      </div>
    </div>`;
  }

  // ---------- Hover Delta Preview ----------
  function updateHoverTip() {
    const tip = $('hovertip');
    if (!st || hoverCell === null) { tip.classList.add('hidden'); return; }
    const me = st.players[0];
    const b = E.board(st);

    if (isHumanTurn() && sel.cardSlot !== null) {
      const e = me.cards[sel.cardSlot];
      if (e && E.nestOK(me, b, e.card, hoverCell)) {
        let gain = '';
        if (e.card.isSpirit) gain = `+${E.score(st, 0).spiritPreview}`;
        else if (e.card.isWhisper) gain = me.caps[hoverCell] ? '+5 (shared)' : '+2';
        else gain = `+${e.card.pts[e.placed] - E.cardPoints(e)}`;
        tip.innerHTML = `${e.card.name} <span class="delta-animal">${gain}</span>`;
        tip.classList.remove('hidden');
        return;
      }
    }

    if (isHumanTurn() && st.turn.hand.length) {
      const color = st.turn.hand[sel.hand] || st.turn.hand[0];
      const leg = E.legalCells(st, 0, color, sel.placeSanctuary);
      if (leg.includes(hoverCell)) {
        const before = E.score(st, 0);
        const nextStacks = me.stacks.slice();
        nextStacks[hoverCell] += color;
        const nextSancCell = (sel.placeSanctuary && me.sanctuaryCell === -1) ? hoverCell : me.sanctuaryCell;
        const after = E.scoreRaw(b, nextStacks, me.caps, me.whispers, me.cards, me.done, me.spirit, me.spiritActivated, me.sanctuary, nextSancCell);
        const delta = after.total - before.total;

        const unlocked = [];
        const hypoPlayer = { stacks: nextStacks, caps: me.caps, whispers: me.whispers, sanctuaryCell: nextSancCell };
        me.cards.forEach((e) => {
          const had = E.matchingPlacements(me, b, e.card).length;
          const now = E.matchingPlacements(hypoPlayer, b, e.card).length;
          if (now > had) unlocked.push(e.card.name);
        });

        const dCls = delta > 0 ? 'delta-pos' : 'delta-zero';
        const dTxt = delta >= 0 ? `+${delta}` : `${delta}`;
        const label = (hoverCell === nextSancCell && me.sanctuary)
          ? `Sanctuary ${nextStacks[hoverCell].length}/4`
          : D.TOKENS[color].name;
        tip.innerHTML = `${label} <span class="${dCls}">${dTxt}</span>` +
          (unlocked.length ? `<span class="delta-animal">${unlocked.join(', ')}</span>` : '');
        tip.classList.remove('hidden');
        return;
      }
    }

    // Show settled cube names on hover
    const names = [];
    if (me.caps[hoverCell]) names.push(me.caps[hoverCell].name);
    if (me.whispers && me.whispers[hoverCell]) names.push(me.whispers[hoverCell].name);
    if (names.length) {
      tip.textContent = names.join(' + ');
      tip.classList.remove('hidden');
      return;
    }

    tip.classList.add('hidden');
  }

  // ---------- Persistence & Stats ----------
  function saveGame() {
    if (!st) return;
    try {
      if (st.over) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, E.serialize(st));
    } catch (_) {}
  }

  function loadStats() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATS_KEY));
      if (raw && typeof raw.played === 'number') return raw;
    } catch (_) {}
    return { played: 0, wins: 0, bestScore: 0, bestSolo: 0, bestSuns: 0, recent: [] };
  }

  function recordGameEnd() {
    if (recordedEnd || !st || !st.over) return;
    recordedEnd = true;
    const stats = loadStats();
    const myScore = E.score(st, 0);
    const ranked = st.players
      .map((p, i) => ({ p, s: E.score(st, i), cubes: E.cubeCount(p) }))
      .sort((a, b) => (b.s.total - a.s.total) || (b.cubes - a.cubes));

    stats.played++;
    if (!st.solo && ranked[0].p.human) stats.wins++;
    if (myScore.total > stats.bestScore) stats.bestScore = myScore.total;

    let suns = null;
    if (st.solo) {
      suns = D.soloSuns(myScore.total, st.boardId, !!st.opts.spirits);
      if (myScore.total > stats.bestSolo) stats.bestSolo = myScore.total;
      if (suns > stats.bestSuns) stats.bestSuns = suns;
    }

    stats.recent.unshift({
      date: new Date().toLocaleDateString(),
      mode: st.solo ? 'Solo' : `${st.opts.bots} Bot${st.opts.bots > 1 ? 's' : ''}`,
      board: E.board(st).shortName,
      score: myScore.total,
      won: st.solo ? `${suns} Sun${suns === 1 ? '' : 's'}` : (ranked[0].p.human ? 'Win' : `#${ranked.findIndex((r) => r.p.human) + 1}`),
    });
    if (stats.recent.length > 12) stats.recent.pop();
    try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (_) {}
  }

  // ---------- Render ----------
  function needSpirit() { return st && st.opts.spirits && !st.players[0].spirit; }
  function needSanctuary() { return st && st.opts.sanctuaries && !st.players[0].sanctuary; }
  function isHumanTurn() { return st && !st.over && st.current === 0 && !busy && !needSpirit() && !needSanctuary(); }

  function render() {
    if (!st) return;
    const me = st.players[0];
    const b = E.board(st);
    const myTurn = isHumanTurn();
    if (sel.hand >= st.turn.hand.length) sel.hand = 0;
    if (me.sanctuaryCell >= 0) sel.placeSanctuary = false;

    $('pouchmeta').textContent = `${st.bag.length}`;
    $('deckmeta').textContent = `${st.deck.length}`;

    const wrap = $('boardwrap');
    wrap.className = 'board-frame side-' + b.id;

    const infoBtn = $('boardinfo');
    if (infoBtn) {
      infoBtn.classList.toggle('hidden', !b.gimmick);
      if (!b.gimmick) $('boardtip').classList.add('hidden');
    }

    $('display').innerHTML = st.display.map((set, i) => set
      ? `<div class="set ${myTurn && st.turn.setIdx === null ? 'clickable' : ''}" data-set="${i}">${set.map((c) => tokenChip(c)).join('')}</div>`
      : '<div class="set empty"></div>').join('');

    const shTitle = $('sheettitle');
    if (shTitle) shTitle.textContent = st.solo ? 'Solo' : 'Players';

    const canTake = myTurn && !st.turn.tookCard && !st.turn.discardedCard && me.cards.length < E.MAX_CARDS;
    const canDiscard = st.solo && myTurn && !st.turn.tookCard && !st.turn.discardedCard;
    $('market').className = 'card-grid' + (st.solo ? ' solo-market' : '');
    $('market').innerHTML = st.market.map((c, i) => {
      if (!c) return '<div class="card empty"></div>';
      const discBtn = canDiscard ? `<button class="discard-btn" data-discard="${i}" title="Discard">×</button>` : '';
      return cardHTML(c, 0, `data-market="${i}" data-cardid="${c.id}"`, canTake ? 'clickable' : '', discBtn);
    }).join('');

    // Score Lens bar
    const sc = E.score(st, 0);
    const lensChip = (id, dotCls, label, val) =>
      `<span class="lens-chip ${activeLens === id ? 'active' : ''}" data-lens="${id}" title="${label}"><span class="sdot ${dotCls}"></span><span class="lens-lbl">${label}</span> <b>${val}</b></span>`;
    const waterLabel = b.waterMode === 'islands' ? 'Islands' : 'River';
    $('myscore').innerHTML =
      `<div class="score-total">${sc.total}</div>` +
      lensChip('tree', 'g', 'Trees', sc.tree) +
      lensChip('mountain', 'r', 'Mtn', sc.mountain) +
      lensChip('field', 'y', 'Fields', sc.field) +
      lensChip('building', 'k', 'Bldg', sc.building) +
      lensChip('water', 'w', waterLabel, sc.water) +
      `<span class="lens-chip" style="cursor:default" title="Animals"><span class="sdot a"></span><span class="lens-lbl">Animals</span> <b>${sc.animals}</b></span>` +
      (st.opts.whispers ? `<span class="lens-chip" style="cursor:default" title="Whispers"><span class="sdot wh"></span><span class="lens-lbl">Whispers</span> <b>${sc.whispers}</b></span>` : '') +
      (me.sanctuary ? lensChip('sanctuary', 'sc', 'Sanctuary', sc.sanctuary) : '') +
      (me.spirit ? `<span class="lens-chip" style="cursor:default" title="${me.spirit.text}"><span class="sdot sp"></span><span class="lens-lbl">Spirit</span> <b>${me.spiritActivated ? sc.spirit : 0}</b></span>` : '');

    $('myboard').innerHTML = boardSVG(me, 35, true, activeLens);
    anim = { cell: -1, kind: null };
    updateHoverTip();

    // Hand tray
    const hand = st.current === 0 ? st.turn.hand : [];
    $('hand').innerHTML = hand.length
      ? hand.map((c, i) => `<span class="handtok ${i === sel.hand && sel.cardSlot === null ? 'sel' : ''}" data-hand="${i}" title="${D.TOKENS[c].name}"><span class="keyhint">${i + 1}</span>${tokenChip(c, 'big')}</span>`).join('')
      : '';

    // Sanctuary Bar
    const sbar = $('sanctuarybar');
    if (me.sanctuary) {
      sbar.classList.remove('hidden');
      sbar.classList.toggle('armed', sel.placeSanctuary);
      const stStr = me.sanctuaryCell >= 0 ? me.stacks[me.sanctuaryCell] : '';
      const done = E.isSanctuaryDone(me);
      const [c0, c1] = me.sanctuary.colors;
      const n0 = stStr.split('').filter((x) => x === c0).length;
      const n1 = stStr.split('').filter((x) => x === c1).length;
      const dots =
        `<span class="sanc-dot ${n0 >= 1 ? '' : 'empty'}" style="background:${D.TOKENS[c0].fill}"></span>` +
        `<span class="sanc-dot ${n0 >= 2 ? '' : 'empty'}" style="background:${D.TOKENS[c0].fill}"></span>` +
        `<span class="sanc-dot ${n1 >= 1 ? '' : 'empty'}" style="background:${D.TOKENS[c1].fill}"></span>` +
        `<span class="sanc-dot ${n1 >= 2 ? '' : 'empty'}" style="background:${D.TOKENS[c1].fill}"></span>`;

      const curColor = hand[sel.hand];
      const canStartNow = myTurn && me.sanctuaryCell === -1 && curColor && me.sanctuary.colors.includes(curColor);
      let rightAction = '';
      if (done) rightAction = `<span class="meta-pill">Complete</span>`;
      else if (me.sanctuaryCell === -1) rightAction = `<button id="startsancbtn" ${canStartNow ? '' : 'disabled'}>${sel.placeSanctuary ? 'Cancel' : 'Start'}</button>`;
      else rightAction = `<span class="meta-pill">${stStr.length}/4</span>`;
      sbar.innerHTML = `<div class="sanc-info"><b>${me.sanctuary.name}</b><span class="sanc-dots">${dots}</span></div>${rightAction}`;
    } else {
      sbar.classList.add('hidden');
    }

    // Active habitat cards
    const freeSlots = E.MAX_CARDS - me.cards.length;

    let cardsHTML = me.cards.map((e, i) => {
      const ready = myTurn && E.nestCells(st, 0, i).length > 0;
      const canFree = myTurn && E.canFreeToSanctuary(st, 0, i);
      const cls = [ready || canFree ? 'ready clickable' : '', sel.cardSlot === i ? 'armed' : ''].join(' ').trim();
      const footBtn = canFree ? `<button class="sanc-free-btn" data-sancfree="${i}">Move to Sanctuary</button>` : '';
      return cardHTML(e.card, e.placed, `data-slot="${i}" data-cardid="${e.card.id}"`, cls, '', footBtn);
    }).join('');
    for (let k = 0; k < freeSlots; k++) cardsHTML += '<div class="slot-empty"></div>';
    $('mycards').innerHTML = cardsHTML;

    $('mydone').innerHTML = me.done.map((e) =>
      `<span class="done-pill ${e.card.isSpirit ? 'spirit-done' : ''}">${e.card.name} ${e.card.isSpirit ? '· Active' : (e.card.isWhisper ? '' : '+' + E.cardPoints(e))}</span>`
    ).join('');

    $('undo').disabled = !(myTurn && st.turn.history.length);
    $('endturn').disabled = !(myTurn && E.canEndTurn(st));

    // Right panel: Solo tracker OR Bot opponents
    if (st.solo) {
      const suns = D.soloSuns(sc.total, st.boardId, !!st.opts.spirits);
      const nextThresholds = [40, 70, 90, 110, 130, 140, 150, 160];
      const nextT = nextThresholds.find((x) => x > sc.total) || 160;
      const pct = Math.min(100, Math.round((sc.total / nextT) * 100));
      const stats = loadStats();
      $('opponents').innerHTML = `<div class="solo-card">
        <div class="section-head"><h2>Solo</h2><span class="meta-pill">${b.shortName}</span></div>
        <div class="solo-suns">${sunsHTML(suns)}</div>
        <div class="solo-bar-wrap"><div class="solo-bar" style="width:${pct}%"></div></div>
        <div class="solo-meta"><span><b>${sc.total}</b> pts (${suns} Sun${suns === 1 ? '' : 's'})</span><span>Next: ${nextT}</span></div>
        <div class="solo-meta" style="margin-top:6px"><span>Best: <b>${stats.bestSolo}</b></span><span>${stats.bestSuns} Suns</span></div>
      </div>`;
    } else {
      $('opponents').innerHTML = st.players.slice(1).map((p, k) => {
        const i = k + 1;
        const ps = E.score(st, i);
        return `<div class="opp ${st.current === i && !st.over ? 'active' : ''}" data-peek="${i}">
          <div class="opp-head">
            <span class="oname">${p.name}</span>
            <span class="oscore">${ps.total}</span>
          </div>
          ${boardSVG(p, 15, false, null)}
          <div class="ocards">
            ${p.cards.map((e) => `<span class="mini">${e.card.name} ${e.placed}/${e.card.pts.length}</span>`).join('')}
            ${p.done.map((e) => `<span class="mini done">${e.card.name}</span>`).join('')}
          </div>
        </div>`;
      }).join('');
    }

    $('log').innerHTML = st.log.slice(-10).map((l) => `<div>${l}</div>`).join('');

    if (st.over) {
      recordGameEnd();
      showEnd();
    }
  }

  // ---------- Modals ----------
  function categoryIconSVG(key) {
    const tokMap = { tree: 'G', mountain: 'R', field: 'Y', building: 'K', water: 'W' };
    if (tokMap[key]) {
      return `<svg viewBox="-16 -16 32 32" class="col-ic" aria-hidden="true">${woodenDiscSVG(0, -2, 13.5, tokMap[key], true, false)}</svg>`;
    }
    if (key === 'animals') {
      return `<svg viewBox="-16 -16 32 32" class="col-ic" aria-hidden="true">${cubeCapSVG(0, 6, 30, null, 'animal')}</svg>`;
    }
    if (key === 'whispers') {
      return `<svg viewBox="-16 -16 32 32" class="col-ic" aria-hidden="true">${cubeCapSVG(0, 6, 30, null, 'whisper')}</svg>`;
    }
    if (key === 'spirit') {
      return `<svg viewBox="-16 -16 32 32" class="col-ic" aria-hidden="true">${cubeCapSVG(0, 6, 30, null, 'spirit')}</svg>`;
    }
    if (key === 'sanctuary') {
      return `<svg viewBox="-16 -16 32 32" class="col-ic" aria-hidden="true">${sanctuaryCapSVG(0, 6, 30)}</svg>`;
    }
    return '';
  }

  function showEnd() {
    const rows = st.players
      .map((p, i) => ({ p, s: E.score(st, i), cubes: E.cubeCount(p) }))
      .sort((a, b) => (b.s.total - a.s.total) || (b.cubes - a.cubes));

    const b = E.board(st);
    const cols = [
      ['tree', 'Trees'], ['mountain', 'Mountains'], ['field', 'Fields'],
      ['building', 'Buildings'], ['water', b.waterMode === 'islands' ? 'Islands' : 'River'],
      ['animals', 'Animals'],
    ];
    if (st.opts.whispers) cols.push(['whispers', 'Whispers']);
    if (st.opts.sanctuaries) cols.push(['sanctuary', 'Sanctuary']);
    if (st.opts.spirits) cols.push(['spirit', 'Spirit']);

    let headline = '';
    if (st.solo) {
      const suns = D.soloSuns(rows[0].s.total, st.boardId, !!st.opts.spirits);
      const prefix = st.daily ? `Daily ${st.daily} · ` : '';
      headline = `<h2>${prefix}${rows[0].s.total} pts</h2>
        <div class="solo-suns" style="text-align:center">${sunsHTML(suns)} <span class="muted">(${suns} Sun${suns === 1 ? '' : 's'})</span></div>`;
    } else {
      const won = rows[0].p.human;
      headline = `<h2>${won ? 'Victory' : `${rows[0].p.name} wins`}</h2>`;
      if (won) FX.win();
    }

    $('endbody').innerHTML = headline +
      `<table class="end-table"><tr><th></th>${cols.map((c) => `<th title="${c[1]}" aria-label="${c[1]}">${categoryIconSVG(c[0])}</th>`).join('')}<th title="Total" aria-label="Total">Σ</th></tr>` +
      rows.map((r, idx) => `<tr class="${idx === 0 ? 'winner' : ''}"><td>${r.p.name}</td>${cols.map((c) => `<td>${r.s[c[0]]}</td>`).join('')}<td class="tot-col"><b>${r.s.total}</b></td></tr>`).join('') +
      `</table><p class="muted" style="text-align:center">Cubes: ${rows.map((r) => `${r.p.name} ${r.cubes}`).join(' · ')}</p>`;
    $('endmodal').classList.remove('hidden');
  }

  function promptSpirit() {
    const p = st.players[0];
    $('spiritbody').innerHTML = p.spiritChoices.map((sp, k) =>
      `<button class="spirit-pick" data-sp="${k}">
        <h3>${sp.name}</h3>
        ${patternSVG(sp)}
        <p>${sp.text}</p>
      </button>`
    ).join('');
    $('spiritmodal').classList.remove('hidden');
  }

  function promptSanctuary() {
    const p = st.players[0];
    $('sancbody').innerHTML = p.sanctuaryChoices.map((sc, k) =>
      `<button class="spirit-pick" data-sanc="${k}">
        <h3>${sc.name}</h3>
        <div style="display:flex;gap:6px">${sc.colors.map((c) => tokenChip(c)).join('')}</div>
        <p>${sc.desc}</p>
      </button>`
    ).join('');
    $('sancmodal').classList.remove('hidden');
  }

  function showStats() {
    const s = loadStats();
    $('statsbody').innerHTML = `
      <div class="stat-grid">
        <div class="stat-tile"><b>${s.played}</b><span>Games</span></div>
        <div class="stat-tile"><b>${s.bestScore}</b><span>High Score</span></div>
        <div class="stat-tile"><b>${s.bestSuns}</b><span>Best Suns</span></div>
      </div>
      ${s.recent.length ? `<table><tr><th>Date</th><th>Mode</th><th>Board</th><th>Score</th><th>Result</th></tr>` +
        s.recent.map((r) => `<tr><td>${r.date}</td><td>${r.mode}</td><td>${r.board}</td><td><b>${r.score}</b></td><td>${r.won}</td></tr>`).join('') + `</table>`
        : '<p class="muted">No completed games yet.</p>'}`;
    $('statsmodal').classList.remove('hidden');
  }

  function showPeek(pi) {
    const p = st.players[pi];
    if (!p) return;
    const sc = E.score(st, pi);
    const b = E.board(st);
    const frameCls = b.id === 'plaza' ? 'side-plaza' : (b.id === 'drylands' ? 'side-drylands' : (b.waterMode === 'islands' ? 'side-islands' : 'side-river'));
    $('peekbody').innerHTML = `
      <h2>${p.name} · ${sc.total} pts</h2>
      <p class="muted">Trees ${sc.tree} · Mtn ${sc.mountain} · Fields ${sc.field} · Bldg ${sc.building} · Water ${sc.water} · Animals ${sc.animals}${st.opts.whispers ? ` · Whispers ${sc.whispers}` : ''}${p.sanctuary ? ` · Sanctuary ${sc.sanctuary}` : ''}${p.spirit ? ` · Spirit ${sc.spirit}` : ''}</p>
      <div class="board-frame ${frameCls}" style="margin:10px auto">${boardSVG(p, 30, false, null)}</div>`;
    $('peekmodal').classList.remove('hidden');
  }

  function refreshResumeBanner() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { $('resumewrap').classList.add('hidden'); return; }
      const saved = E.deserialize(raw);
      if (!saved || saved.over) { $('resumewrap').classList.add('hidden'); return; }
      const b = E.board(saved);
      $('resumedesc').textContent = `${saved.solo ? 'Solo' : saved.opts.bots + ' Bot(s)'} · ${b.shortName} · Round ${saved.round}`;
      $('resumewrap').classList.remove('hidden');
    } catch (_) {
      $('resumewrap').classList.add('hidden');
    }
  }

  // ---------- Flow ----------
  function runBots(fromBot) {
    if (st.over || st.current === 0) {
      busy = false;
      saveGame();
      render();
      if (!st.over && fromBot) {
        showToast(st.endTriggered ? 'Final round — Your turn' : 'Your turn', { ms: 1600, final: !!st.endTriggered });
      }
      return;
    }
    busy = true;
    render();
    showToast(`${st.players[st.current].name} playing…`, { ms: 1100, final: !!st.endTriggered });
    const thinkMs = fastBots ? 140 : 480;
    const gapMs = fastBots ? 90 : 280;
    setTimeout(() => {
      AI.playTurn(st);
      E.endTurn(st);
      saveGame();
      render();
      setTimeout(() => runBots(true), gapMs);
    }, thinkMs);
  }

  function newGame(opts) {
    st = E.newGame(opts);
    sel = { hand: 0, cardSlot: null, placeSanctuary: false };
    activeLens = null;
    hoverCard = null;
    hoverCell = null;
    busy = false;
    recordedEnd = false;
    st.players.slice(1).forEach((p, i) => {
      if (p.spiritChoices) E.chooseSpirit(st, i + 1, AI.pickSpirit(st, i + 1));
      if (p.sanctuaryChoices) E.chooseSanctuary(st, i + 1, AI.pickSanctuary(st, i + 1));
    });
    $('endmodal').classList.add('hidden');
    $('setupmodal').classList.add('hidden');
    $('boardtip').classList.add('hidden');
    $('cancelsetup').classList.remove('hidden');
    E.log(st, st.solo ? 'Solo game started.' : 'Game started.');
    if (needSpirit()) promptSpirit();
    else if (needSanctuary()) promptSanctuary();
    else showToast('Your turn', { ms: 1400 });
    saveGame();
    render();
  }

  // ---------- Input Handlers ----------
  function onClick(ev) {
    const el = (q) => ev.target.closest(q);
    let n;

    if ((n = el('#boardinfo'))) {
      if (!st) return;
      const b = E.board(st);
      const tip = $('boardtip');
      if (b.gimmick && tip) {
        tip.innerHTML = `<b>${b.shortName}</b>${b.gimmick}`;
        tip.classList.toggle('hidden');
      }
      return;
    }
    const btip = $('boardtip');
    if (btip && !btip.classList.contains('hidden') && !el('#boardtip')) {
      btip.classList.add('hidden');
    }

    if ((n = el('[data-close]'))) {
      const m = $(n.dataset.close);
      if (m) m.classList.add('hidden');
      return;
    }
    if (ev.target.classList && ev.target.classList.contains('modal')) {
      if (ev.target.dataset.dismiss || (ev.target.id === 'setupmodal' && st) || ev.target.id === 'endmodal') {
        ev.target.classList.add('hidden');
        return;
      }
    }

    if ((n = el('[data-sp]'))) {
      E.chooseSpirit(st, 0, +n.dataset.sp);
      FX.cube(true);
      $('spiritmodal').classList.add('hidden');
      if (needSanctuary()) promptSanctuary();
      saveGame();
      render();
      return;
    }
    if ((n = el('[data-sanc]'))) {
      E.chooseSanctuary(st, 0, +n.dataset.sanc);
      FX.cube(true);
      $('sancmodal').classList.add('hidden');
      saveGame();
      render();
      return;
    }
    if ((n = el('#startsancbtn'))) {
      if (isHumanTurn()) { sel.placeSanctuary = !sel.placeSanctuary; sel.cardSlot = null; render(); }
      return;
    }
    if ((n = el('[data-lens]'))) {
      const id = n.dataset.lens;
      activeLens = activeLens === id ? null : id;
      render();
      return;
    }
    if ((n = el('[data-peek]'))) {
      showPeek(+n.dataset.peek);
      return;
    }
    if (!isHumanTurn()) return;

    if ((n = el('[data-sancfree]'))) {
      ev.stopPropagation();
      if (E.freeAnimalToSanctuary(st, +n.dataset.sancfree)) {
        FX.complete(); sel.cardSlot = null; saveGame(); render();
      }
      return;
    }
    if ((n = el('[data-discard]'))) {
      ev.stopPropagation();
      if (E.discardMarketCard(st, +n.dataset.discard)) { FX.card(); saveGame(); render(); }
      return;
    }
    if ((n = el('[data-set]'))) {
      if (E.takeSet(st, +n.dataset.set)) {
        FX.draft(); sel.hand = 0; sel.cardSlot = null; sel.placeSanctuary = false; saveGame();
      }
    } else if ((n = el('[data-market]'))) {
      const mi = +n.dataset.market;
      if (E.takeCard(st, mi)) {
        FX.card(); saveGame();
      } else if (st.market[mi]) {
        $('inspectbody').innerHTML = cardHTML(st.market[mi], 0, '', '');
        $('inspectmodal').classList.remove('hidden');
        return;
      }
    } else if ((n = el('[data-hand]'))) {
      sel.hand = +n.dataset.hand; sel.cardSlot = null; sel.placeSanctuary = false;
    } else if ((n = el('[data-slot]'))) {
      const s = +n.dataset.slot;
      const e = st.players[0].cards[s];
      if (e && E.nestCells(st, 0, s).length === 0) {
        $('inspectbody').innerHTML = cardHTML(e.card, e.placed, '', '');
        $('inspectmodal').classList.remove('hidden');
        return;
      }
      sel.cardSlot = sel.cardSlot === s ? null : s;
      sel.placeSanctuary = false;
    } else if ((n = el('[data-cell]'))) {
      const cell = +n.dataset.cell;
      if (sel.cardSlot !== null) {
        const before = E.score(st, 0).total;
        const cardBefore = st.players[0].cards[sel.cardSlot];
        const wasSpirit = cardBefore && cardBefore.card.isSpirit;
        const willComplete = cardBefore && (cardBefore.placed + 1 >= cardBefore.card.pts.length);
        if (E.placeCube(st, sel.cardSlot, cell)) {
          anim = { cell, kind: 'cube' };
          const delta = E.score(st, 0).total - before;
          flashDelta(delta, willComplete ? `${cardBefore.card.name} complete` : '');
          if (willComplete) FX.complete();
          else FX.cube(wasSpirit);
          if (!st.players[0].cards[sel.cardSlot] || !E.nestCells(st, 0, sel.cardSlot).length) sel.cardSlot = null;
          saveGame();
        }
      } else if (st.turn.hand.length) {
        const before = E.score(st, 0).total;
        if (E.placeToken(st, sel.hand, cell, sel.placeSanctuary)) {
          anim = { cell, kind: 'token' };
          const delta = E.score(st, 0).total - before;
          if (delta > 0) flashDelta(delta, '');
          FX.place(st.players[0].stacks[cell].length);
          sel.placeSanctuary = false;
          sel.hand = Math.min(sel.hand, st.turn.hand.length - 1);
          saveGame();
        }
      }
    } else {
      return;
    }
    render();
  }

  function findCardById(id) {
    return D.CREATURES.find((c) => c.id === id) ||
      D.WHISPERS.find((w) => w.id === id) ||
      D.SPIRITS.find((s) => s.id === id) || null;
  }

  function onPointerOver(ev) {
    if (!st || !window.matchMedia('(hover: hover)').matches) return;
    const cellEl = ev.target.closest('#myboard [data-cell]');
    if (cellEl) {
      const idx = +cellEl.dataset.cell;
      if (hoverCell !== idx) {
        hoverCell = idx;
        $('myboard').innerHTML = boardSVG(st.players[0], 35, true, activeLens);
        updateHoverTip();
      }
      return;
    }
    const cardEl = ev.target.closest('[data-cardid]');
    if (cardEl) {
      const c = findCardById(cardEl.dataset.cardid);
      if (hoverCard !== c) {
        hoverCard = c;
        $('myboard').innerHTML = boardSVG(st.players[0], 35, true, activeLens);
      }
      return;
    }
    if (hoverCell !== null || hoverCard !== null) {
      hoverCell = null;
      hoverCard = null;
      $('myboard').innerHTML = boardSVG(st.players[0], 35, true, activeLens);
      updateHoverTip();
    }
  }

  function syncAudioBtn() { $('soundbtn').classList.toggle('muted', FX.isMuted()); }

  function init() {
    document.body.addEventListener('click', onClick);
    document.body.addEventListener('mouseover', onPointerOver);
    $('myboard').addEventListener('mouseleave', () => {
      if (hoverCell !== null) {
        hoverCell = null;
        if (st) $('myboard').innerHTML = boardSVG(st.players[0], 35, true, activeLens);
        updateHoverTip();
      }
    });

    $('undo').onclick = () => {
      if (isHumanTurn() && E.undo(st)) {
        FX.undo(); sel.cardSlot = null; sel.placeSanctuary = false; saveGame(); render();
      }
    };
    $('endturn').onclick = () => {
      if (!isHumanTurn() || !E.canEndTurn(st)) return;
      const hist = st.turn.history;
      const placedN = hist.filter((h) => h.type === 'place').length;
      const drafted = hist.find((h) => h.type === 'card');
      const cubesN = hist.filter((h) => h.type === 'cube' || h.type === 'sancFree').length;
      const parts = [`You placed ${placedN}`];
      if (drafted && drafted.card) parts.push(`took ${drafted.card.name}`);
      if (cubesN) parts.push(`settled ${cubesN}`);
      E.log(st, `${parts.join(', ')} · ${E.score(st, 0).total} pts`);
      sel = { hand: 0, cardSlot: null, placeSanctuary: false };
      hoverCell = null;
      const wasEnd = !!st.endTriggered;
      E.endTurn(st);
      saveGame();
      if (st.solo && !st.over && !wasEnd && st.endTriggered) {
        showToast('Final round', { ms: 1800, final: true });
      }
      runBots(false);
    };

    $('soundbtn').onclick = () => { FX.toggle(); syncAudioBtn(); };
    syncAudioBtn();

    const fsBtn = $('fsbtn');
    const fsRoot = document.documentElement;
    const canFs = !!(fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (!canFs || isStandalone) {
      fsBtn.classList.add('hidden');
      if (isStandalone) document.body.classList.add('is-fs');
    } else {
      const syncFs = () => {
        const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
        fsBtn.classList.toggle('is-fs', active);
        document.body.classList.toggle('is-fs', active);
      };
      fsBtn.onclick = () => {
        const active = document.fullscreenElement || document.webkitFullscreenElement;
        if (active) {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) Promise.resolve(ex.call(document)).catch(() => {});
        } else {
          const req = fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen;
          if (req) Promise.resolve(req.call(fsRoot, { navigationUI: 'hide' })).catch(() => {});
        }
      };
      document.addEventListener('fullscreenchange', syncFs);
      document.addEventListener('webkitfullscreenchange', syncFs);
      syncFs();
    }

    $('speedbtn').onclick = () => {
      fastBots = !fastBots;
      $('speedbtn').textContent = fastBots ? 'Fast' : 'Normal';
    };

    $('optbots').onchange = () => {
      $('diffwrap').style.display = +$('optbots').value === 0 ? 'none' : 'flex';
    };

    $('newgame').onclick = () => { refreshResumeBanner(); $('setupmodal').classList.remove('hidden'); };
    $('playersbtn').onclick = () => $('right').classList.toggle('mob-open');
    $('closeplayers').onclick = () => $('right').classList.remove('mob-open');
    $('cancelsetup').onclick = () => $('setupmodal').classList.add('hidden');
    $('again').onclick = () => { $('endmodal').classList.add('hidden'); refreshResumeBanner(); $('setupmodal').classList.remove('hidden'); };
    $('closeend').onclick = () => $('endmodal').classList.add('hidden');
    $('rulesbtn').onclick = () => $('rulesmodal').classList.remove('hidden');
    $('closerules').onclick = () => $('rulesmodal').classList.add('hidden');
    $('statsbtn').onclick = showStats;
    $('closestats').onclick = () => $('statsmodal').classList.add('hidden');
    $('resetstats').onclick = () => { try { localStorage.removeItem(STATS_KEY); } catch (_) {} showStats(); };
    $('closepeek').onclick = () => $('peekmodal').classList.add('hidden');

    $('resumebtn').onclick = () => {
      try {
        const saved = E.deserialize(localStorage.getItem(SAVE_KEY));
        if (saved && !saved.over) {
          st = saved;
          sel = { hand: 0, cardSlot: null, placeSanctuary: false };
          activeLens = null;
          busy = false;
          recordedEnd = false;
          $('setupmodal').classList.add('hidden');
          $('cancelsetup').classList.remove('hidden');
          if (needSpirit()) promptSpirit();
          else if (needSanctuary()) promptSanctuary();
          render();
          if (st.current !== 0) runBots();
        }
      } catch (_) {}
    };

    $('dailybtn').onclick = () => newGame(E.dailyConfig());
    $('copyscore').onclick = () => {
      if (!st) return;
      const sc = E.score(st, 0);
      const b = E.board(st);
      const parts = [st.daily ? `Melodies Daily ${st.daily}` : 'Melodies', b.shortName, `${sc.total} pts`];
      if (st.solo) {
        const suns = D.soloSuns(sc.total, st.boardId, !!st.opts.spirits);
        parts.push(`${suns} Sun${suns === 1 ? '' : 's'}`);
      }
      const txt = parts.join(' · ');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => {
          $('copyscore').textContent = 'Copied';
          setTimeout(() => { $('copyscore').textContent = 'Copy'; }, 1400);
        }).catch(() => {});
      }
    };

    $('start').onclick = () => newGame({
      bots: +$('optbots').value,
      difficulty: $('optdiff').value,
      board: $('optboard').value,
      moonlit: $('optmoon').checked,
      spirits: $('optspirits').checked,
      sanctuaries: $('optsanctuaries').checked,
      whispers: $('optwhispers').checked,
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        sel.cardSlot = null; sel.placeSanctuary = false; activeLens = null;
        ['setupmodal', 'rulesmodal', 'statsmodal', 'peekmodal', 'inspectmodal', 'boardtip'].forEach((id) => $(id).classList.add('hidden'));
        if (st) render();
        return;
      }
      if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('undo').click(); return; }
      if (e.key === ' ' && st && isHumanTurn() && E.canEndTurn(st) && document.querySelectorAll('.modal:not(.hidden)').length === 0) {
        e.preventDefault(); $('endturn').click(); return;
      }
      if (/^[1-3]$/.test(e.key) && st && isHumanTurn() && st.turn.hand.length >= +e.key) {
        sel.hand = +e.key - 1; sel.cardSlot = null; sel.placeSanctuary = false; render();
      }
    });

    // Always keep a live board rendered behind the setup modal so canceling never shows an empty page
    refreshResumeBanner();
    try {
      const saved = E.deserialize(localStorage.getItem(SAVE_KEY));
      if (saved && !saved.over) st = saved;
    } catch (_) {}
    if (!st) {
      st = E.newGame({
        bots: +$('optbots').value,
        difficulty: $('optdiff').value,
        board: $('optboard').value,
        moonlit: $('optmoon').checked,
        spirits: $('optspirits').checked,
        sanctuaries: $('optsanctuaries').checked,
        whispers: $('optwhispers').checked,
      });
    }
    $('cancelsetup').classList.remove('hidden');
    render();
  }

  G.UI = { init, newGame, _state: () => st };
  window.addEventListener('DOMContentLoaded', init);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})(window);
