// Section 3: Selected work.
//
//   section-work-{dark,light}.svg          840 header strip
//   card-row-{1,2,3}-{dark,light}.svg       840 wide, two 414-wide cards side by side with a 12px
//                                           gutter, so the grid edges are flush with every other
//                                           840-wide section and both cards share one height
//   section-work-compact-*, card-row-N-compact-*   420 wide phone variants (>= 13px type), the
//                                           row's two cards stacked
//
// Only TERM is public; the README links it with a text line under the grid (a row image holds two
// cards, so the image itself is never a link).

const FKEY = '3'; // page order: 1 Hero, 2 About, 3 Selected work (see STYLE.md)
const ROW_W = 840;
const GUTTER = 12;
const CARD_W = (ROW_W - GUTTER) / 2; // 414
const SUBTITLE = '4-app enterprise suite on one shared platform + fintech & quant';

/* ---------------------------------------------------------------- */
/* layout (desktop card)                                             */
/* ---------------------------------------------------------------- */
const L = {
  pad: 16,
  rowY: 14, // top of the code/title/status row
  rowH: 20,
  metaY: 47, // baseline of the category line
  ruleY: 57,
  descY: 73, // first description baseline
  descLH: 14.5,
  descLines: 3,
  descSize: 11,
  hlY: 123, // first highlight baseline
  hlLH: 14.5,
  hlSize: 11,
  figY: 167, // top of the figures strip
  figH: 34,
  chipY: 210,
  chipH: 18,
  footY: 238, // top of the footer band
  footH: 28,
};
const CARD_H = L.footY + L.footH;

// "Test files" -> "test files", but "PBO splits" / "E2E journeys" keep their acronym
const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const monthYear = (iso) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
};
const dayMon = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1]}` : '';
};

/** Status → colour + whether the dot is "live" (pulses). */
function statusStyle(status) {
  const s = String(status ?? '').toLowerCase();
  if (/production|live|active/.test(s)) return { fill: 'green', live: true };
  return { fill: 'amber', live: false };
}

export default function render(ctx) {
  const { lib, themes, content, stats } = ctx;
  const { svgDoc, panelHeader, text, rect, hline, vline, chip, baseline, textWidthMax, fitText, wrapText, fontSize, fmtNumber, esc, attrs, r2, compact } = lib;
  const projects = content.projects ?? [];

  /* ---------- local helpers ---------- */

  /** Weekly commits as tiny bars, from the first active week on (bars widen to fill w). */
  function sparkBars(values, { x, y, w, h, mode }) {
    const t = themes[mode];
    let v = (values ?? []).map((n) => Math.max(0, Number(n) || 0));
    const first = v.findIndex((n) => n > 0);
    if (first < 0) return '';
    v = v.slice(first);
    const n = v.length;
    const gap = n > 12 ? 1.5 : 2;
    const bw = r2((w - gap * (n - 1)) / n);
    const max = Math.max(1, ...v);
    let lastActive = -1;
    v.forEach((val, i) => {
      if (val > 0) lastActive = i;
    });
    const out = [`<g transform="translate(${r2(x)} ${r2(y)})">`, `<rect x="0" y="${h - 1}" width="${r2(w)}" height="1" fill="${t.border}"/>`];
    v.forEach((val, i) => {
      if (val <= 0) return;
      const bh = Math.max(2, r2((val / max) * h));
      out.push(`<rect x="${r2(i * (bw + gap))}" y="${r2(h - bh)}" width="${bw}" height="${bh}" fill="${i === lastActive ? t.amber : t.amberDim}"/>`);
    });
    out.push('</g>');
    return out.join('');
  }

  /** Small padlock drawn with shapes (emoji glyphs are not allowed in the SVGs). */
  function lock({ x, y, mode, fill = 'textFaint', s = 1 }) {
    const c = themes[mode][fill] ?? fill;
    return (
      `<g transform="translate(${r2(x)} ${r2(y)}) scale(${s})">` +
      `<path d="M1.9 4.6V3.2a2.1 2.1 0 0 1 4.2 0v1.4" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<rect x="0" y="4.4" width="8" height="5.6" rx="1" fill="${c}"/>` +
      `</g>`
    );
  }

  /** Status pill: dot + label. Anchored right (right) or left (left). Returns {svg, width}. */
  function statusPill({ right, left, y, h, label, mode, px = fontSize('xs') }) {
    const t = themes[mode];
    const st = statusStyle(label);
    const padX = 7;
    const dotW = 10;
    const lab = String(label);
    const w = Math.ceil(padX + dotW + textWidthMax(lab, px) + padX);
    const x = left ?? right - w;
    const cy = r2(y + h / 2);
    return {
      width: w,
      svg:
        `<g class="work-status">` +
        rect({ x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1, r: h / 2, fill: 'panelAlt', stroke: 'border', mode }) +
        `<g opacity=".28"><circle cx="${r2(x + padX + 3)}" cy="${cy}" r="4" fill="${t[st.fill]}"${st.live ? ' class="fx-pulse"' : ''}/></g>` +
        `<circle cx="${r2(x + padX + 3)}" cy="${cy}" r="2" fill="${t[st.fill]}"/>` +
        text({ x: x + padX + dotW, y: baseline(y, h, px), text: lab, size: px, fill: st.fill, mode }) +
        `</g>`,
    };
  }

  /** Figures strip: cells sized to their content, slack shared out evenly. */
  function figuresStrip({ x, y, w, h, figures, mode }) {
    const figs = (figures ?? []).slice(0, 3);
    const parts = [];
    parts.push(rect({ x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1, r: 3, fill: 'panel', stroke: 'border', mode }));
    if (!figs.length) return parts.join('');
    const labPx = fontSize('xs');
    const valPx = fontSize('md');
    const ls = 0.4;
    const cellPad = 10;
    const need = figs.map((f) => Math.max(textWidthMax(String(f.label).toUpperCase(), labPx, { letterSpacing: ls }), textWidthMax(String(f.value), valPx)) + 2 * cellPad);
    const total = need.reduce((s, n) => s + n, 0);
    const even = need.every((n) => n <= w / figs.length);
    const slack = Math.max(0, w - total);
    const scale = total > w ? w / total : 1;
    let cx = x;
    figs.forEach((f, i) => {
      const cw = even ? w / figs.length : need[i] * scale + slack / figs.length;
      if (i > 0) parts.push(vline({ x: cx, y: y + 7, h: h - 14, stroke: 'border', mode }));
      const inner = cw - 2 * cellPad;
      parts.push(
        text({ x: cx + cellPad, y: y + 15, text: String(f.value), size: valPx, weight: 700, fill: 'amber', maxWidth: inner, mode }) +
          text({ x: cx + cellPad, y: y + 27.5, text: String(f.label).toUpperCase(), size: labPx, fill: 'textFaint', letterSpacing: ls, maxWidth: inner, mode }),
      );
      cx += cw;
    });
    return parts.join('');
  }

  /** Figures as flowing "value label" items, wrapped (compact). Returns {svg, height}. */
  function figuresFlow({ x, y, w, figures, mode, valPx, labPx, lh }) {
    const t = themes[mode];
    const items = (figures ?? []).slice(0, 3).map((f) => ({ v: String(f.value), l: lowerFirst(String(f.label)) }));
    const lines = [[]];
    let used = 0;
    const sep = '  ·  ';
    const sepW = textWidthMax(sep, labPx);
    for (const it of items) {
      const iw = textWidthMax(it.v, valPx) + textWidthMax(` ${it.l}`, labPx);
      const add = (lines[lines.length - 1].length ? sepW : 0) + iw;
      if (lines[lines.length - 1].length && used + add > w) {
        lines.push([it]);
        used = iw;
      } else {
        lines[lines.length - 1].push(it);
        used += add;
      }
    }
    const svg = lines
      .map((ln, i) =>
        `<text x="${x}" y="${r2(y + i * lh)}" font-size="${labPx}">` +
        ln
          .map(
            (it, k) =>
              (k ? `<tspan fill="${t.textFaint}">${esc(sep)}</tspan>` : '') +
              `<tspan fill="${t.amber}" font-weight="700" font-size="${valPx}">${esc(it.v)}</tspan><tspan fill="${t.textDim}"> ${esc(it.l)}</tspan>`,
          )
          .join('') +
        `</text>`,
      )
      .join('');
    return { svg, height: lines.length * lh };
  }

  /** One row of stack chips; overflow collapses into a "+N" chip. */
  function stackRow({ x, y, w, items, mode, size = 'xs', h = L.chipH, padX = 6, gap = 5 }) {
    const opts = { size, h, padX };
    const list = items ?? [];
    const widths = list.map((label) => chip({ x: 0, y: 0, label, mode, ...opts }).width);
    let used = 0;
    let fit = 0;
    for (let i = 0; i < list.length; i++) {
      const rest = list.length - (i + 1);
      const moreW = rest > 0 ? chip({ x: 0, y: 0, label: `+${rest}`, mode, variant: 'ghost', ...opts }).width + gap : 0;
      if (used + widths[i] + moreW > w) break;
      used += widths[i] + gap;
      fit = i + 1;
    }
    const out = [];
    let cx = x;
    for (let i = 0; i < fit; i++) {
      const c = chip({ x: cx, y, label: list[i], mode, ...opts });
      out.push(c.svg);
      cx += c.width + gap;
    }
    if (fit < list.length) out.push(chip({ x: cx, y, label: `+${list.length - fit}`, mode, variant: 'ghost', ...opts }).svg);
    return out.join('');
  }

  /** Code key, same width on every card (sized for the longest code) so titles line up. */
  const keyW = (px) => Math.ceil(Math.max(...projects.map((p) => textWidthMax(p.code, px, { letterSpacing: 0.6 }))) + 16);
  function codeKey({ x, y, h, code, mode, px }) {
    const w = keyW(px);
    return {
      width: w,
      svg:
        rect({ x, y, w, h, r: themes[mode].radius.key, fill: 'amber', mode }) +
        text({ x: x + w / 2, y: baseline(y, h, px), text: code, size: px, weight: 700, fill: 'onAmber', anchor: 'middle', letterSpacing: 0.6, mode }),
    };
  }

  /** Footer: weekly bars when there is enough history, else "since DD MON" (no lone stray bar). */
  function activityBits(s) {
    const nz = (s.weekly ?? []).filter((n) => Number(n) > 0).length;
    return { bars: nz >= 4, since: dayMon(s.firstCommit || s.createdAt) };
  }

  /** Card frame pieces drawn into a row document: background, texture, accent, border. */
  function cardShell({ x, y, w, h, mode, id, accent, body }) {
    const t = themes[mode];
    return (
      `<g transform="translate(${r2(x)} ${r2(y)})">` +
      `<g clip-path="url(#${id}-clip)">` +
      `<rect width="${w}" height="${h}" fill="${t.bg}"/>` +
      `<rect width="${w}" height="${h}" fill="url(#wk-tex)"/>` +
      rect({ x: 0, y: 0, w, h: 2, fill: 'border', mode }) +
      rect({ x: 0, y: 0, w: 72, h: 2, fill: accent, mode }) +
      body +
      `</g>` +
      `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${t.radius.outer}" fill="none" stroke="${t.border}"/>` +
      `</g>`
    );
  }
  const cardClip = (id, w, h, r) => `<clipPath id="${id}-clip"><rect width="${w}" height="${h}" rx="${r}"/></clipPath>`;
  const texDef = (t) => `<pattern id="wk-tex" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="${t.text}" opacity="${t.textureOpacity}"/></pattern>`;

  /* ---------- header strip ---------- */

  const buildHeader = (mode, isCompact) => {
    const t = themes[mode];
    const W = isCompact ? compact.width : t.width;
    const P = isCompact ? compact.pad : t.pad;
    const H = isCompact ? 50 : 44;
    const hdr = isCompact
      ? panelHeader({ x: P, y: 9, w: W - 2 * P, fkey: FKEY, label: 'Selected work', right: 'SUITE + FINTECH + QUANT', rightFill: 'textDim', size: compact.fontSizes.sm, metaSize: compact.fontSizes.xs, h: compact.headerHeight, mode })
      : panelHeader({ x: P, y: 8, w: W - 2 * P, fkey: FKEY, label: 'Selected work', right: SUBTITLE, rightFill: 'textDim', mode });
    return svgDoc({ width: W, height: H, mode, title: 'Selected work', desc: `Section header: ${SUBTITLE}.`, body: hdr.svg });
  };

  /* ---------- desktop card body (origin = card top-left) ---------- */

  const cardBody = (p, mode) => {
    const t = themes[mode];
    const W = CARD_W;
    const P = L.pad;
    const inner = W - 2 * P;
    const s = stats?.projects?.[p.code] ?? {};
    const parts = [];

    // row 1: code key · title ............ status pill
    const keyPx = fontSize('sm');
    const keyH = 18;
    const key = codeKey({ x: P, y: L.rowY + (L.rowH - keyH) / 2, h: keyH, code: p.code, mode, px: keyPx });
    parts.push(key.svg);
    const pill = statusPill({ right: W - P, y: L.rowY + 1, h: 18, label: p.status, mode });
    parts.push(pill.svg);
    const titleX = P + key.width + 10;
    const titleMax = W - P - pill.width - 10 - titleX;
    parts.push(text({ x: titleX, y: baseline(L.rowY, L.rowH, 'lg'), text: p.title, size: 'lg', weight: 700, fill: 'text', maxWidth: titleMax, mode }));

    // row 2: CATEGORY · SINCE MON YYYY (category dropped when it just repeats the title)
    const sameAsTitle = String(p.category ?? '').trim().toLowerCase() === String(p.title ?? '').trim().toLowerCase();
    const since = monthYear(s.firstCommit || s.createdAt);
    const metaBits = [];
    if (p.category && !sameAsTitle) metaBits.push(String(p.category).toUpperCase());
    if (since) metaBits.push(`SINCE ${since}`);
    parts.push(text({ x: titleX, y: L.metaY, text: metaBits.join('  ·  '), size: 'xs', fill: 'textFaint', letterSpacing: 0.6, maxWidth: W - P - titleX, mode }));
    parts.push(hline({ x: P, y: L.ruleY, w: inner, stroke: 'border', mode }));

    const desc = wrapText(p.description, inner, L.descSize, { maxLines: L.descLines });
    desc.forEach((ln, i) => parts.push(text({ x: P, y: L.descY + i * L.descLH, text: ln, size: L.descSize, fill: 'textDim', mode })));

    const bulletW = textWidthMax('▸ ', L.hlSize);
    (p.highlights ?? []).slice(0, 3).forEach((h, i) => {
      const by = L.hlY + i * L.hlLH;
      parts.push(text({ x: P, y: by, text: '▸', size: L.hlSize, fill: 'amber', mode }) + text({ x: P + bulletW, y: by, text: h, size: L.hlSize, fill: 'text', maxWidth: inner - bulletW, mode }));
    });

    parts.push(figuresStrip({ x: P, y: L.figY, w: inner, h: L.figH, figures: p.figures, mode }));
    parts.push(stackRow({ x: P, y: L.chipY, w: inner, items: p.stack, mode }));

    // footer band: weekly bars (or "since") + commits ............ visibility
    parts.push(rect({ x: 0, y: L.footY, w: W, h: L.footH, fill: 'panel', mode }));
    parts.push(hline({ x: 0, y: L.footY, w: W, stroke: 'border', mode }));
    const fy = baseline(L.footY, L.footH, 'xs');
    const act = activityBits(s);
    let cx0 = P;
    if (act.bars) {
      const barsW = 52;
      const barsH = 12;
      parts.push(sparkBars(s.weekly, { x: P, y: L.footY + (L.footH - barsH) / 2, w: barsW, h: barsH, mode }));
      cx0 = P + barsW + 8;
    }
    const nStr = fmtNumber(s.commits ?? 0);
    const sinceTxt = !act.bars && act.since ? ` · since ${act.since}` : '';
    parts.push(
      `<text${attrs({ x: cx0, y: fy, 'font-size': fontSize('xs') })}>` +
        `<tspan fill="${t.text}" font-weight="700">${esc(nStr)}</tspan>` +
        `<tspan fill="${t.textFaint}"> commits${esc(sinceTxt)}</tspan></text>`,
    );
    footRight(parts, { p, mode, W, P, fy, px: fontSize('xs'), leftEnd: cx0 + textWidthMax(`${nStr} commits${sinceTxt}`, 'xs'), footY: L.footY, footH: L.footH });
    return parts.join('');
  };

  function footRight(parts, { p, mode, W, P, fy, px, leftEnd, footY, footH }) {
    if (p.public && p.url) {
      const room = W - P - (leftEnd + 12);
      const path = String(p.url).replace(/^https?:\/\//, '');
      let shown = `PUBLIC ↗ ${path}`;
      if (textWidthMax(shown, px) > room) shown = `PUBLIC ↗ ${path.replace(/^[^/]+\//, '')}`;
      parts.push(text({ x: W - P, y: fy, text: shown, size: px, fill: 'cyan', anchor: 'end', maxWidth: room, mode }));
    } else {
      const lab = 'PRIVATE · anonymized';
      const lw = textWidthMax(lab, px);
      const s = px / 10;
      parts.push(text({ x: W - P, y: fy, text: lab, size: px, fill: 'textFaint', anchor: 'end', mode }));
      parts.push(lock({ x: W - P - lw - 13 * s, y: footY + (footH - 10 * s) / 2 - 0.5, mode, s }));
    }
  }

  /* ---------- compact card body: returns {svg, h} ---------- */

  const compactBody = (p, mode) => {
    const t = themes[mode];
    const fs = compact.fontSizes;
    const W = compact.width;
    const P = compact.pad;
    const inner = W - 2 * P;
    const s = stats?.projects?.[p.code] ?? {};
    const parts = [];
    let y = 14;
    // row 1: key + title
    const key = codeKey({ x: P, y, h: 22, code: p.code, mode, px: fs.sm });
    parts.push(key.svg);
    const titleX = P + key.width + 10;
    parts.push(text({ x: titleX, y: baseline(y, 22, fs.lg), text: p.title, size: fs.lg, weight: 700, fill: 'text', maxWidth: W - P - titleX, mode }));
    y += 30;
    // row 2: status pill + since
    const pill = statusPill({ left: P, y, h: 22, label: p.status, mode, px: fs.xs });
    parts.push(pill.svg);
    const since = monthYear(s.firstCommit || s.createdAt);
    if (since) parts.push(text({ x: P + pill.width + 10, y: baseline(y, 22, fs.xs), text: `SINCE ${since}`, size: fs.xs, fill: 'textFaint', letterSpacing: 0.4, maxWidth: W - P - (P + pill.width + 10), mode }));
    y += 32;
    parts.push(hline({ x: P, y, w: inner, stroke: 'border', mode }));
    y += 20;
    const lh = 19;
    wrapText(p.description, inner, fs.sm, { maxLines: 4 }).forEach((ln) => {
      parts.push(text({ x: P, y, text: ln, size: fs.sm, fill: 'textDim', mode }));
      y += lh;
    });
    y += 4;
    const bulletW = textWidthMax('▸ ', fs.sm);
    (p.highlights ?? []).slice(0, 2).forEach((h) => {
      parts.push(text({ x: P, y, text: '▸', size: fs.sm, fill: 'amber', mode }) + text({ x: P + bulletW, y, text: h, size: fs.sm, fill: 'text', maxWidth: inner - bulletW, mode }));
      y += lh;
    });
    y += 6;
    const figs = figuresFlow({ x: P, y, w: inner, figures: p.figures, mode, valPx: fs.md, labPx: fs.sm, lh: 20 });
    parts.push(figs.svg);
    y += figs.height - 6;
    parts.push(stackRow({ x: P, y, w: inner, items: p.stack, mode, size: fs.xs, h: 24, padX: 7, gap: 6 }));
    y += 24 + 14;
    // footer band
    const footH = 34;
    parts.push(rect({ x: 0, y, w: W, h: footH, fill: 'panel', mode }));
    parts.push(hline({ x: 0, y, w: W, stroke: 'border', mode }));
    const fy = baseline(y, footH, fs.xs);
    const act = activityBits(s);
    const nStr = fmtNumber(s.commits ?? 0);
    const sinceTxt = !act.bars && act.since ? ` · since ${act.since}` : '';
    parts.push(`<text x="${P}" y="${fy}" font-size="${fs.xs}"><tspan fill="${t.text}" font-weight="700">${esc(nStr)}</tspan><tspan fill="${t.textFaint}"> commits${esc(sinceTxt)}</tspan></text>`);
    const shortP = { ...p, url: p.url && String(p.url).replace(/^https?:\/\/github\.com\//, 'https://') };
    footRight(parts, { p: shortP, mode, W, P, fy, px: fs.xs, leftEnd: P + textWidthMax(`${nStr} commits${sinceTxt}`, fs.xs), footY: y, footH });
    y += footH;
    return { svg: parts.join(''), h: Math.ceil(y) };
  };

  /* ---------- rows ---------- */

  const rows = [];
  for (let i = 0; i < projects.length; i += 2) rows.push(projects.slice(i, i + 2));

  const buildRow = (row, ri, mode) => {
    const t = themes[mode];
    const defs = [texDef(t)];
    const body = [];
    row.forEach((p, k) => {
      const id = `c${k}`;
      defs.push(cardClip(id, CARD_W, CARD_H, t.radius.outer));
      body.push(cardShell({ x: k * (CARD_W + GUTTER), y: 0, w: CARD_W, h: CARD_H, mode, id, accent: p.public ? 'cyan' : 'amber', body: cardBody(p, mode) }));
    });
    return svgDoc({
      width: ROW_W,
      height: CARD_H,
      mode,
      title: `Selected work, row ${ri + 1}: ${row.map((p) => `${p.code} ${p.title}`).join(' and ')}`,
      desc: row.map((p) => cardDesc(p)).join(' '),
      defs: defs.join(''),
      body: body.join(''),
      frame: false,
      texture: 'none',
      bg: 'none',
    });
  };

  const buildRowCompact = (row, ri, mode) => {
    const t = themes[mode];
    const W = compact.width;
    const defs = [texDef(t)];
    const body = [];
    let y = 0;
    row.forEach((p, k) => {
      const id = `c${k}`;
      const b = compactBody(p, mode);
      defs.push(cardClip(id, W, b.h, t.radius.outer));
      body.push(cardShell({ x: 0, y, w: W, h: b.h, mode, id, accent: p.public ? 'cyan' : 'amber', body: b.svg }));
      y += b.h + GUTTER;
    });
    return svgDoc({
      width: W,
      height: y - GUTTER,
      mode,
      title: `Selected work, row ${ri + 1}: ${row.map((p) => `${p.code} ${p.title}`).join(' and ')}`,
      desc: row.map((p) => cardDesc(p)).join(' '),
      defs: defs.join(''),
      body: body.join(''),
      frame: false,
      texture: 'none',
      bg: 'none',
    });
  };

  const cardDesc = (p) => {
    const s = stats?.projects?.[p.code] ?? {};
    const vis = p.public ? 'Public repository' : 'Private client work, anonymized';
    return `${p.code}, ${p.title}: ${p.description} Status: ${p.status}. Stack: ${(p.stack ?? []).join(', ')}. ${fmtNumber(s.commits ?? 0)} commits. ${vis}.`;
  };

  const out = [];
  for (const mode of ['dark', 'light']) {
    out.push({ file: `section-work-${mode}.svg`, svg: buildHeader(mode, false) });
    out.push({ file: `section-work-compact-${mode}.svg`, svg: buildHeader(mode, true) });
  }
  rows.forEach((row, ri) => {
    for (const mode of ['dark', 'light']) {
      out.push({ file: `card-row-${ri + 1}-${mode}.svg`, svg: buildRow(row, ri, mode) });
      out.push({ file: `card-row-${ri + 1}-compact-${mode}.svg`, svg: buildRowCompact(row, ri, mode) });
    }
  });
  return out;
}
