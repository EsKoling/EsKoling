// "How I build": the agent pipeline, spec -> ship.
//
// Desktop (build-*.svg, 840): six stage cards in rows of three. One rail runs through the vertical
// middle of each row (visible in the margins and in the gaps between cards, where a ▸ marks the
// direction), leaves the last card of a row at its right middle, returns left through the middle
// of the row gap and enters the next row at the left; it ends in a short stub from the last card's
// right middle into a live dot. The rail is drawn static and faint, so the still / reduced-motion
// frame shows the flow; an amber packet travels it on a loop (CSS dashoffset) and each station
// key flashes as the packet enters its card. Checks pop in once, in sequence.
//
// Compact (build-compact-*.svg, 420, >= 13px): the same stages as a vertical list on a rail.

const NAME = 'build';
const FKEY = '4'; // page order: 1 Hero, 2 About, 3 Selected work, 4 How I build (STYLE.md)
// process fact (the ~95% claim lives in the hero and About)
const CAPTION = [
  { s: 'Every milestone: ', fill: 'amber', weight: 700 },
  { s: 'spec', fill: 'text' },
  { s: ' → ', fill: 'amber' },
  { s: 'agents', fill: 'text' },
  { s: ' → ', fill: 'amber' },
  { s: '2 review agents', fill: 'text' },
  { s: ' → ', fill: 'amber' },
  { s: 'green CI', fill: 'text' },
];

export default function render(ctx) {
  const { lib, themes, content } = ctx;
  const { svgDoc, panelHeader, panel, rect, text, wrapText, fitText, textWidthMax, baseline, esc, attrs, anim, r2, compact } = lib;

  const stages = (content?.build?.stages ?? []).slice(0, 9);
  if (stages.length === 0) throw new Error('build.mjs: content.build.stages is empty');
  const descText =
    'Six stages connected left to right: ' +
    stages.map((s, i) => `${i + 1}. ${s.label} (${s.detail}; ${s.figure})`).join(' ') +
    ' Every milestone goes spec, agents, two review agents, green CI.';

  const caption = (t, x, y, size) =>
    `<text${attrs({ x, y, 'font-size': size })}>` +
    `<tspan fill="${t.amber}" font-weight="700">▍</tspan><tspan> </tspan>` +
    CAPTION.map((p) => `<tspan fill="${t[p.fill]}"${p.weight ? ` font-weight="${p.weight}"` : ''}>${esc(p.s)}</tspan>`).join('') +
    `</text>`;

  const checkMark = (t, mode, x, top, delay) =>
    `<g class="build-ck" style="${anim({ delay, dur: 0.35 })}">` +
    rect({ x, y: top, w: 11, h: 11, r: 2, fill: t.mode === 'dark' ? 'rgba(63,214,138,0.14)' : 'rgba(23,112,58,0.10)', mode }) +
    `<path d="M${r2(x + 2.6)} ${r2(top + 5.8)}l2.3 2.3 4.2-4.8" fill="none" stroke="${t.green}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</g>`;

  const baseCss = (PERIOD, TRAVEL, TRAIL, len) => {
    const pctTravel = r2(TRAVEL * 100);
    return [
      `@keyframes build-run{0%{stroke-dashoffset:${TRAIL};opacity:1}${pctTravel}%{stroke-dashoffset:${-len};opacity:1}${r2(pctTravel + 0.01)}%,100%{stroke-dashoffset:${-len};opacity:0}}`,
      `.build-pkp{opacity:0;animation:build-run ${PERIOD}s linear infinite}`,
      `@keyframes build-flash{0%{opacity:0}2%,5%{opacity:1}10%,100%{opacity:0}}`,
      `.build-lit{opacity:0;animation:build-flash ${PERIOD}s ease-out infinite}`,
      `@keyframes build-pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}`,
      `.build-ck{transform-box:fill-box;transform-origin:50% 50%;animation:build-pop .35s cubic-bezier(.3,1.6,.5,1) both}`,
    ].join('');
  };

  /* ================= desktop ================= */
  const build = (mode) => {
    const t = themes[mode];
    const W = t.width;
    const P = t.pad;
    const inner = W - 2 * P;
    const parts = [];

    let y = 14;
    const hdr = panelHeader({ x: P, y, w: inner, fkey: FKEY, label: 'How I build', right: `SPEC → SHIP · ${stages.length} STAGES · AGENT PIPELINE`, mode });
    parts.push(hdr.svg);
    y += hdr.height + t.spacing.md;

    const COLS = Math.min(3, stages.length);
    const ROWS = Math.ceil(stages.length / COLS);
    const GAP_X = 22;
    const cardW = (inner - GAP_X * (COLS - 1)) / COLS; // 252
    const cardH = 80;
    const KEY_W = 24;
    const KEY_H = 16;
    const ROW_GAP = 30;
    const padX = 12;
    const textW = cardW - 2 * padX;
    const labSize = stages.every((st) => textWidthMax(st.label, 'md') <= cardW - padX - 10) ? 'md' : 'sm';
    const firstTop = y + KEY_H / 2 + 1;
    const rowTop = (r) => firstTop + r * (cardH + ROW_GAP);
    const midY = (r) => Math.round(rowTop(r) + cardH / 2) + 0.5;
    // the free band between a row's bottom and the next row's key chips
    const gapY = (r) => Math.round(rowTop(r) + cardH + (ROW_GAP - KEY_H / 2) / 2) + 0.5;
    const cardX = (c) => P + c * (cardW + GAP_X);

    // ---- rail path ----
    const XL = 9;
    const XR = W - 9;
    const RAD = 6;
    const q = (Math.PI * RAD) / 2;
    const xStart = XL + RAD;
    const xEnd = P + inner + 10; // stub out of the last card's right middle, into the live dot
    let d = `M${xStart} ${midY(0)}`;
    let len = 0;
    const rowBegin = [{ dist: 0, x0: xStart }];
    for (let r = 0; r < ROWS; r++) {
      const my = midY(r);
      const x0 = rowBegin[r].x0;
      if (r === ROWS - 1) {
        d += `H${xEnd}`;
        len += xEnd - x0;
        break;
      }
      const gy = gapY(r);
      const ny = midY(r + 1);
      d +=
        `H${XR - RAD}A${RAD} ${RAD} 0 0 1 ${XR} ${my + RAD}V${gy - RAD}A${RAD} ${RAD} 0 0 1 ${XR - RAD} ${gy}` +
        `H${XL + RAD}A${RAD} ${RAD} 0 0 0 ${XL} ${gy + RAD}V${ny - RAD}A${RAD} ${RAD} 0 0 0 ${XL + RAD} ${ny}`;
      len += XR - RAD - x0 + q + (gy - RAD - (my + RAD)) + q + (XR - XL - 2 * RAD) + q + (ny - RAD - (gy + RAD)) + q;
      rowBegin.push({ dist: len, x0: XL + RAD });
    }
    len = r2(len);
    const distAt = (r, x) => rowBegin[r].dist + (x - rowBegin[r].x0);

    // ---- timing ----
    const T0 = 0.7;
    const PERIOD = 8;
    const TRAVEL = 0.84;
    const travelS = PERIOD * TRAVEL;
    const TRAIL = 64;
    const HEAD = 12;
    const arrive = (dist) => r2(T0 + (dist / (len + TRAIL)) * travelS);

    // static rail (faint, solid) + start dot: the flow reads without motion
    parts.push(`<path d="${d}" fill="none" stroke="${t.amber}" stroke-opacity=".35" stroke-width="1.2" stroke-linejoin="round"/>`);
    parts.push(`<circle cx="${xStart}" cy="${midY(0)}" r="2.4" fill="${t.amber}" opacity=".6"/>`);
    // packet (below the cards: it shows in the margins, the gaps and on the returns)
    const dashGap = r2(len + TRAIL + 200);
    const pk = (dash, width, opacity, cap = 'butt') =>
      `<path class="build-pkp" d="${d}" fill="none" stroke="${t.amber}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-dashoffset="${TRAIL}" stroke-opacity="${opacity}" stroke-linecap="${cap}" style="animation-delay:${T0}s"/>`;
    parts.push(pk(`${TRAIL} ${dashGap}`, 3, t.mode === 'dark' ? 0.28 : 0.22) + pk(`0 ${TRAIL - HEAD} ${HEAD} ${dashGap}`, 2.5, 1, 'round'));
    // direction marks: ▸ centred in each gap, ◂ along each return
    const tri = (cx, cy, dir) => `<path d="M${r2(cx - dir * 3)} ${r2(cy - 4)}L${r2(cx + dir * 3.5)} ${cy}L${r2(cx - dir * 3)} ${r2(cy + 4)}Z" fill="${t.amberDim}"/>`;
    for (let r = 0; r < ROWS; r++) {
      const n = Math.min(COLS, stages.length - r * COLS);
      for (let c = 0; c < n - 1; c++) parts.push(tri(cardX(c) + cardW + GAP_X / 2, midY(r), 1));
      if (r < ROWS - 1) for (let c = 0; c < COLS; c++) parts.push(tri(cardX(c) + cardW / 2, gapY(r), -1));
    }

    // ---- cards ----
    const keys = [];
    stages.forEach((st, i) => {
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      const x = r2(cardX(c));
      const top = rowTop(r);
      const kx = x + 10;
      const ky = top - KEY_H / 2 + 0.5;
      const num = String(i + 1).padStart(2, '0');
      const tArr = arrive(distAt(r, x));
      const g = [];
      g.push(panel({ x, y: top, w: cardW, h: cardH, mode }));
      g.push(text({ x: x + padX, y: top + 23, text: st.label, size: labSize, weight: 700, fill: 'text', maxWidth: cardW - padX - 10, mode }));
      wrapText(st.detail, textW, 'sm', { maxLines: 2 }).forEach((ln, k) => g.push(text({ x: x + padX, y: top + 39 + k * 14, text: ln, size: 'sm', fill: 'textDim', mode })));
      const fy = top + cardH - 9;
      const ckx = x + padX;
      g.push(checkMark(t, mode, ckx, fy - 9, tArr + 0.05));
      const figMax = textW - 10 - 8;
      const fig = fitText(st.figure, figMax - 12, 'sm');
      const tagX = ckx + 16;
      const tagW = Math.min(figMax, Math.ceil(textWidthMax(fig, 'sm') + 12));
      g.push(rect({ x: tagX, y: fy - 12.5, w: tagW, h: 17, r: t.radius.chip, fill: 'amberWash', mode }));
      g.push(text({ x: r2(tagX + tagW / 2), y: fy, text: fig, size: 'sm', weight: 700, fill: 'amber', anchor: 'middle', mode }));
      // station key on the card's top edge, with a solid overlay that flashes as the packet enters
      const kTextY = baseline(ky, KEY_H, 'sm');
      const k = [];
      k.push(rect({ x: kx, y: ky, w: KEY_W, h: KEY_H, r: t.radius.key, fill: 'panel', stroke: 'amberDim', mode }));
      k.push(text({ x: kx + KEY_W / 2, y: kTextY, text: num, size: 'sm', weight: 700, fill: 'amber', anchor: 'middle', mode }));
      k.push(
        `<g class="build-lit" style="animation-delay:${tArr}s">` +
          rect({ x: kx - 0.5, y: ky - 0.5, w: KEY_W + 1, h: KEY_H + 1, r: t.radius.key, fill: 'amber', mode }) +
          text({ x: kx + KEY_W / 2, y: kTextY, text: num, size: 'sm', weight: 700, fill: 'onAmber', anchor: 'middle', mode }) +
          `</g>`,
      );
      const rise = anim({ delay: 0.1 + i * t.motion.stagger });
      parts.push(`<g class="fx-rise" style="${rise}">${g.join('')}</g>`);
      keys.push(`<g class="fx-rise" style="${rise}">${k.join('')}</g>`);
    });
    parts.push(...keys);
    // end of the line: shipped = live
    const lastY = midY(ROWS - 1);
    parts.push(`<circle cx="${xEnd}" cy="${lastY}" r="5" fill="${t.green}" opacity="0.18"/>`);
    parts.push(`<circle class="fx-pulse" cx="${xEnd}" cy="${lastY}" r="2.8" fill="${t.green}"/>`);

    const capY = rowTop(ROWS - 1) + cardH + 23;
    const capW = textWidthMax(`▍ ${CAPTION.map((p) => p.s).join('')}`, 'md');
    parts.push(caption(t, P, capY, t.fontSizes[capW <= inner ? 'md' : 'sm']));
    const H = Math.round(capY + 14);

    return svgDoc({ width: W, height: H, mode, title: 'How I build: an agent pipeline from spec to ship', desc: descText, style: baseCss(PERIOD, TRAVEL, TRAIL, len), body: parts.join('') });
  };

  /* ================= compact ================= */
  const buildCompact = (mode) => {
    const t = themes[mode];
    const fs = compact.fontSizes;
    const W = compact.width;
    const P = compact.pad;
    const inner = W - 2 * P;
    const parts = [];
    let y = 10;
    const hdr = panelHeader({ x: P, y, w: inner, fkey: FKEY, label: 'How I build', right: 'SPEC → SHIP', size: fs.sm, metaSize: fs.xs, h: compact.headerHeight, mode });
    parts.push(hdr.svg);
    y += hdr.height + 14;
    const KEY_W = 30;
    const KEY_H = 20;
    const railX = P + KEY_W / 2;
    const tx = P + KEY_W + 12;
    const tw = W - P - tx;
    const rows = [];
    stages.forEach((st, i) => {
      const top = y;
      const g = [];
      const lines = wrapText(st.detail, tw, fs.sm, { maxLines: 2 });
      g.push(text({ x: tx, y: top + 15, text: st.label, size: fs.md, weight: 700, fill: 'text', maxWidth: tw, mode }));
      lines.forEach((ln, k) => g.push(text({ x: tx, y: top + 35 + k * 18, text: ln, size: fs.sm, fill: 'textDim', mode })));
      const fy = top + 35 + lines.length * 18 + 4;
      g.push(checkMark(t, mode, tx, fy - 10, 0.5 + i * 0.25));
      g.push(text({ x: tx + 17, y: fy, text: st.figure, size: fs.sm, weight: 700, fill: 'amber', maxWidth: tw - 17, mode }));
      const num = String(i + 1).padStart(2, '0');
      const key = rect({ x: P, y: top + 1, w: KEY_W, h: KEY_H, r: t.radius.key, fill: 'amber', mode }) + text({ x: P + KEY_W / 2, y: baseline(top + 1, KEY_H, fs.sm), text: num, size: fs.sm, weight: 700, fill: 'onAmber', anchor: 'middle', mode });
      rows.push({ top, svg: `<g class="fx-rise" style="${anim({ delay: 0.1 + i * 0.12 })}">${g.join('')}${key}</g>` });
      y = fy + 22;
    });
    // rail behind the keys, from the first key to a live dot after the last stage
    const endY = y - 10;
    parts.push(`<path d="M${railX + 0.5} ${rows[0].top + 11}V${endY}" stroke="${t.amber}" stroke-opacity=".35" stroke-width="1.2" fill="none"/>`);
    rows.forEach((rw, i) => {
      if (i > 0) parts.push(`<path d="M${railX - 3.5} ${rw.top - 9}L${railX + 0.5} ${rw.top - 4}L${railX + 4.5} ${rw.top - 9}Z" fill="${t.amberDim}"/>`);
      parts.push(rw.svg);
    });
    parts.push(`<circle cx="${railX + 0.5}" cy="${endY}" r="5" fill="${t.green}" opacity="0.18"/><circle class="fx-pulse" cx="${railX + 0.5}" cy="${endY}" r="2.8" fill="${t.green}"/>`);
    parts.push(text({ x: railX + 14, y: endY + 4.5, text: 'LIVE', size: fs.xs, weight: 700, fill: 'green', letterSpacing: 0.6, mode }));
    y = endY + 30;
    // caption on two lines
    parts.push(
      `<text x="${P}" y="${y}" font-size="${fs.sm}"><tspan fill="${t.amber}" font-weight="700">▍ Every milestone:</tspan></text>` +
        `<text x="${P}" y="${y + 19}" font-size="${fs.sm}">${CAPTION.slice(1)
          .map((p) => `<tspan fill="${t[p.fill]}">${esc(p.s)}</tspan>`)
          .join('')}</text>`,
    );
    const H = Math.round(y + 19 + 14);
    return svgDoc({ width: W, height: H, mode, title: 'How I build: an agent pipeline from spec to ship', desc: descText, style: baseCss(8, 0.84, 64, 100), body: parts.join('') });
  };

  return [
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-${mode}.svg`, svg: build(mode) })),
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-compact-${mode}.svg`, svg: buildCompact(mode) })),
  ];
}
