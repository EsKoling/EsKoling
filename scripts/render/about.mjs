// Section 2: About.
// Left: a terminal panel that "cats" README.txt (content.about) with a line-number gutter and
// soft-wrapped lines. Right: a DESK key/value box with hiring facts (content.desk: status,
// engagement, where, languages, focus), so it does not repeat the hero's PROFILE panel.
// Output: about-{dark,light}.svg (840) and about-compact-{dark,light}.svg (420, >= 13px, the
// DESK box under the text).

const NAME = 'about';

// Emoji / flag glyphs render as letters or tofu on some platforms; the README keeps them, the SVG doesn't.
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|️|‍/gu;
const clean = (s) =>
  String(s ?? '')
    .replace(EMOJI_RE, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();

// Syntax-highlight style phrases (matched case-sensitively; phrases not present are ignored).
// Order matters only for overlaps: earlier wins.
const HIGHLIGHTS = [
  ['AI-native engineer', 'amber', 700],
  ['95%', 'amber', 700],
  ['two of them in production', 'green'],
  ['(public)', 'cyan'],
  ['EsKo', 'text', 700],
  ['Halo!', 'text'],
  ['I direct', 'text', 700],
  ['enterprise suite', 'text'],
  ['market terminal', 'text'],
  ['quant research lab', 'text'],
];

/** Per-character style map for a string: array of {fill, weight} | null. */
function styleMap(str) {
  const map = new Array(str.length).fill(null);
  for (const [phrase, fill, weight] of HIGHLIGHTS) {
    const st = { fill, weight }; // one object per phrase so style runs coalesce
    let from = 0;
    for (;;) {
      const i = str.indexOf(phrase, from);
      if (i < 0) break;
      const free = map.slice(i, i + phrase.length).every((m) => m === null);
      if (free) for (let k = i; k < i + phrase.length; k++) map[k] = st;
      from = i + phrase.length;
    }
  }
  return map;
}

const CARET = '█'; // full block

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function monthYear(iso) {
  const d = new Date(`${String(iso ?? '').slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '—';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export default function render(ctx) {
  const { lib, themes, content, stats } = ctx;
  const { svgDoc, panelHeader, panel, rect, hline, vline, text, typeText, wrapText, anim, esc, attrs, baseline, dot, glow, r2, compact } = lib;

  const aboutLines = (content.about ?? []).map(clean).filter(Boolean);

  // hiring facts; the status row (green, live dot) is drawn last
  const desk = (content.desk ?? [
    { key: 'STATUS', value: 'open to work', status: true },
    { key: 'WHERE', value: 'remote · UTC+7' },
    { key: 'FOCUS', value: 'ERP · Fintech · Quant' },
  ]).map((r) => ({ key: String(r.key).toUpperCase(), value: String(r.value), status: !!r.status }));
  const profileRows = [...desk.filter((r) => !r.status), ...desk.filter((r) => r.status)];

  const build = (mode, isCompact = false) => {
    const t = themes[mode];
    const W = isCompact ? compact.width : t.width;
    const P = isCompact ? compact.pad : t.pad;
    const inner = W - 2 * P;
    const sp = t.spacing;
    const fs = isCompact ? compact.fontSizes : t.fontSizes;
    const parts = [];
    let y = 14;

    // ---- header strip -------------------------------------------------------
    const hdr = isCompact
      ? panelHeader({ x: P, y: 10, w: inner, fkey: '2', label: 'About', right: 'README.TXT', size: fs.sm, metaSize: fs.xs, h: compact.headerHeight, mode })
      : panelHeader({ x: P, y, w: inner, fkey: '2', label: 'About', right: `README.TXT · ${aboutLines.length} LINES · UTF-8`, mode });
    if (isCompact) y = 10;
    parts.push(hdr.svg);
    y += hdr.height + sp.md;

    // ---- geometry -------------------------------------------------------------
    const profW = isCompact ? inner : 226;
    const gap = sp.md;
    const termW = isCompact ? inner : inner - profW - gap; // 562
    const termX = P;
    const barH = isCompact ? 28 : 22; // title row inside both panels
    const bodySize = fs.sm;
    const lh = isCompact ? 19 : 16; // baseline-to-baseline for wrapped copy
    const paraGap = 2; // extra space between logical lines
    const gutterW = isCompact ? 26 : 30; // line-number gutter
    const textX = termX + gutterW + 10;
    const textMax = termX + termW - 12 - textX; // ~510

    // soft-wrap every logical line
    const wrapped = aboutLines.map((s) => ({ src: s, lines: wrapText(s, textMax, bodySize) }));
    const visual = wrapped.reduce((n, w) => n + w.lines.length, 0);
    const padTop = 10;
    const padBot = 8;
    const bodyH = padTop + visual * lh + Math.max(0, wrapped.length - 1) * paraGap + padBot;
    const panelH = Math.round(barH + bodyH);
    const top = y;

    // ---- terminal panel -----------------------------------------------------
    parts.push(panel({ x: termX, y: top, w: termW, h: panelH, mode }));
    // title row
    parts.push(rect({ x: termX + 1, y: top + 1, w: termW - 2, h: barH - 1, fill: 'panelAlt', mode, extra: { 'clip-path': `url(#${NAME}-term-clip)` } }));
    parts.push(hline({ x: termX + 1, y: top + barH, w: termW - 2, stroke: 'border', mode }));
    // gutter background + separator
    parts.push(rect({ x: termX + 1, y: top + barH + 1, w: gutterW, h: panelH - barH - 2, fill: 'panelAlt', mode, opacity: 0.55, extra: { 'clip-path': `url(#${NAME}-term-clip)` } }));
    parts.push(vline({ x: termX + gutterW + 1, y: top + barH + 1, h: panelH - barH - 2, stroke: 'border', mode }));

    // prompt typed in the title row
    const cmdStart = 0.25;
    const cmd = typeText({ x: termX + 12, y: baseline(top, barH, fs.sm), prefix: '>', text: 'cat README.txt', size: fs.sm, mode, start: cmdStart, cps: 30, bg: 'panelAlt' });
    parts.push(cmd.svg);
    // right side of the title row: faint path/meta
    parts.push(text({ x: termX + termW - 12, y: baseline(top, barH, fs.xs), text: '~/esko', size: fs.xs, fill: 'textFaint', anchor: 'end', mode, letterSpacing: 0.3 }));

    // body lines
    let ly = top + barH + padTop + bodySize * 0.82;
    let vi = 0;
    const outStart = cmd.end + 0.15;
    wrapped.forEach((w, li) => {
      const map = styleMap(w.src);
      // locate each wrapped line inside the source string to carry styles across the wrap
      let cursor = 0;
      w.lines.forEach((ln, k) => {
        const delay = outStart + vi * t.motion.stagger;
        const at = w.src.indexOf(ln.replace(/…$/, ''), cursor);
        const base = at < 0 ? -1 : at;
        if (at >= 0) cursor = at + ln.length;
        // build tspans by style runs
        let runs = '';
        let buf = '';
        let cur = null;
        const flush = () => {
          if (!buf) return;
          if (cur) runs += `<tspan${attrs({ fill: t[cur.fill] ?? cur.fill, 'font-weight': cur.weight })}>${esc(buf)}</tspan>`;
          else runs += esc(buf);
          buf = '';
        };
        [...ln].forEach((ch, ci) => {
          const st = base >= 0 ? map[base + ci] ?? null : null;
          if ((st && st !== cur) || (!st && cur)) {
            flush();
            cur = st;
          }
          buf += ch;
        });
        flush();
        const g = `<g class="fx-fade" style="${anim({ delay, dur: 0.18 })}">`;
        let num = '';
        if (k === 0) {
          num = text({ x: termX + gutterW - 6, y: r2(ly), text: String(li + 1), size: fs.xs, fill: li === wrapped.length - 1 ? 'amber' : 'textFaint', anchor: 'end', mode });
        }
        const last = li === wrapped.length - 1 && k === w.lines.length - 1;
        // live cursor after the final line: an inline glyph so it follows the real font metrics
        const caret = last
          ? ` <tspan class="${NAME}-caret" fill="${t.amber}" fill-opacity=".85" style="${anim({ delay: outStart + (vi + 1) * t.motion.stagger })}">${CARET}</tspan>`
          : '';
        parts.push(`${g}${num}<text${attrs({ x: textX, y: r2(ly), 'font-size': bodySize, fill: t.textDim })}>${runs}${caret}</text></g>`);
        ly += lh;
        vi += 1;
      });
      ly += paraGap;
    });

    // ---- desk box (right; below the text on phones) ----------------------------
    const profX = isCompact ? P : P + termW + gap;
    const profTop = isCompact ? top + panelH + gap : top;
    const profH = isCompact ? barH + 8 + profileRows.length * 28 : panelH;
    {
    const top = profTop;
    const panelH = profH;
    parts.push(panel({ x: profX, y: top, w: profW, h: panelH, mode }));
    parts.push(rect({ x: profX + 1, y: top + 1, w: profW - 2, h: barH - 1, fill: 'panelAlt', mode, extra: { 'clip-path': `url(#${NAME}-prof-clip)` } }));
    parts.push(hline({ x: profX + 1, y: top + barH, w: profW - 2, stroke: 'border', mode }));
    parts.push(`<text${attrs({ x: profX + 12, y: baseline(top, barH, fs.sm), 'font-size': fs.sm, 'font-weight': 700, 'letter-spacing': t.letterSpacing.caps, fill: t.amber })}${glow(mode)}>DESK</text>`);
    parts.push(text({ x: profX + profW - 12, y: baseline(top, barH, fs.xs), text: 'HIRING', size: fs.xs, fill: 'textFaint', anchor: 'end', mode, letterSpacing: 0.6 }));

    const rowsTop = top + barH + 4;
    const rowsH = panelH - barH - 8;
    const rowH = rowsH / profileRows.length;
    const keyX = profX + 12;
    const valX = profX + (isCompact ? 96 : 64);
    const valMax = profX + profW - 10 - valX;
    profileRows.forEach((r, i) => {
      const ry = rowsTop + i * rowH;
      const by = baseline(ry, rowH, fs.sm);
      const delay = 0.35 + i * t.motion.stagger;
      let row = '';
      if (r.status) {
        const wy = Math.round(ry);
        row += rect({ x: profX + 1, y: wy, w: profW - 2, h: top + panelH - 1 - wy, fill: 'green', opacity: mode === 'dark' ? 0.07 : 0.08, mode, extra: { 'clip-path': `url(#${NAME}-prof-clip)` } });
        parts.push(hline({ x: profX + 1, y: wy, w: profW - 2, stroke: 'border', mode }));
      } else if (i > 0) row += hline({ x: profX + 12, y: Math.round(ry), w: profW - 24, stroke: 'border', mode, dash: '1 3' });
      row += text({ x: keyX, y: by, text: r.key, size: fs.xs, fill: 'textFaint', mode, letterSpacing: t.letterSpacing.caps });
      if (r.status) {
        row += dot({ x: valX + 3.5, y: r2(by - fs.sm * 0.33), r: 3.5, fill: 'green', mode, pulse: true });
        row += text({ x: valX + 13, y: by, text: r.value, size: fs.sm, fill: 'green', weight: 700, maxWidth: valMax - 13, mode });
      } else {
        row += text({ x: valX, y: by, text: r.value, size: fs.sm, fill: 'text', maxWidth: valMax, mode });
      }
      parts.push(`<g class="fx-fade" style="${anim({ delay, dur: 0.3 })}">${row}</g>`);
    });
    }

    y = profTop + profH + sp.lg;
    const H = Math.round(y);

    const defs =
      `<clipPath id="${NAME}-term-clip"><rect x="${termX + 1}" y="${top + 1}" width="${termW - 2}" height="${panelH - 2}" rx="${t.radius.panel - 0.5}"/></clipPath>` +
      `<clipPath id="${NAME}-prof-clip"><rect x="${profX + 1}" y="${profTop + 1}" width="${profW - 2}" height="${profH - 2}" rx="${t.radius.panel - 0.5}"/></clipPath>`;

    const desc =
      `README.txt: ${aboutLines.join(' ')} ` +
      `Profile: ${profileRows.map((r) => `${r.key.toLowerCase()} ${r.value}`).join('; ')}.`;

    // caret blink via fill-opacity (CSS opacity does not apply to <tspan>); static state = visible
    const style = `@keyframes ${NAME}-blink{0%,49.9%{fill-opacity:.85}50%,100%{fill-opacity:0}}.${NAME}-caret{animation:${NAME}-blink 1.06s step-end infinite}`;
    return svgDoc({ width: W, height: H, mode, title: 'About EsKo', desc, defs, style, body: parts.join('') });
  };

  return [
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-${mode}.svg`, svg: build(mode) })),
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-compact-${mode}.svg`, svg: build(mode, true) })),
  ];
}
