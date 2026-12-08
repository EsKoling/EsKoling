// Section: Stacks. Two panels:
//   AGENT STACK               the orchestration layer (content.stacks.agent) + how the agents are run
//   STACKS MY AGENTS SHIP IN  the delivery layer: one labelled row of chips per group
//                             (content.stacks.ship), each group keyed by a small square in a
//                             theme colour (cyan / amber / green / textDim).
// Output: stacks-{dark,light}.svg (840, side by side) and stacks-compact-{dark,light}.svg
// (420, >= 13px, the agent panel stacked above the ship panel).

const NAME = 'stacks';
const FKEY = '5'; // page order: 1 Hero, 2 About, 3 Selected work, 4 How I build, 5 Stacks (STYLE.md)

// Category markers for the ship groups (Frontend, Backend, Infra, Quant): theme tokens only.
const GROUP_KEYS = ['cyan', 'amber', 'green', 'textDim'];
// How the agents are run (matches the build pipeline copy). The ~95% claim lives in hero + About.
const RUN_FACTS = [
  { k: 'REVIEW', v: 'security + code' },
  { k: 'MODELS', v: 'tiered by risk' },
];

export default function render(ctx) {
  const { lib, themes, content } = ctx;
  const { svgDoc, panelHeader, panel, rect, hline, text, chip, wrapText, baseline, anim, attrs, esc, glow, r2, compact } = lib;

  const agents = (content?.stacks?.agent ?? []).map(String);
  const groups = Object.entries(content?.stacks?.ship ?? {}).map(([label, items]) => ({ label, items: (items ?? []).map(String) }));
  const toolCount = groups.reduce((n, g) => n + g.items.length, 0);

  /** Wrap chips left-to-right inside maxWidth; each chip gets its own rise-in delay. */
  const flow = ({ x, y, items, maxWidth, mode, variant, start, gap = 6, rowGap = 6, h, size = 'sm' }) => {
    const t = themes[mode];
    const H = h ?? t.chipHeight;
    let cx = x;
    let cy = y;
    const out = [];
    items.forEach((label, i) => {
      const probe = chip({ x: 0, y: 0, label, mode, variant, maxWidth, size, h: H });
      if (cx > x && cx + probe.width > x + maxWidth) {
        cx = x;
        cy += H + rowGap;
      }
      const c = chip({ x: cx, y: cy, label, mode, variant, maxWidth, size, h: H });
      out.push(`<g class="fx-rise" style="${anim({ delay: start + i * t.motion.stagger * 0.6, dur: 0.4 })}">${c.svg}</g>`);
      cx += c.width + gap;
    });
    return { svg: out.join(''), height: cy - y + H };
  };

  /** Agents as a two-column grid of equal key tiles; an odd last item spans both columns. */
  const tiles = ({ x, y, w, items, mode, start, h = 20, gap = 6, size = 'sm' }) => {
    const t = themes[mode];
    const tw = (w - gap) / 2;
    const out = [];
    items.forEach((label, i) => {
      const row = Math.floor(i / 2);
      const colI = i % 2;
      const span = colI === 0 && i === items.length - 1;
      const tx = x + colI * (tw + gap);
      const ty = y + row * (h + gap);
      const ww = span ? w : tw;
      const lab = lib.fitText(label, ww - 8, size);
      out.push(
        `<g class="fx-rise" style="${anim({ delay: start + i * t.motion.stagger, dur: 0.4 })}">` +
          rect({ x: r2(tx) + 0.5, y: ty + 0.5, w: r2(ww) - 1, h: h - 1, r: t.radius.chip, fill: 'amberWash', stroke: 'amberDim', mode }) +
          text({ x: r2(tx + ww / 2), y: baseline(ty, h, size), text: lab, size, fill: 'amber', anchor: 'middle', mode }) +
          `</g>`,
      );
    });
    const rows = Math.ceil(items.length / 2);
    return { svg: out.join(''), height: rows * h + (rows - 1) * gap };
  };

  /** Panel title strip: amber caps label left, a ghost/amber chip on the right, hairline under it. */
  const titleStrip = ({ x, y, w, label, right, mode, size = 'sm', h = 26, chipSize = 'xs', chipH = 16 }) => {
    const t = themes[mode];
    const ls = t.letterSpacing.caps;
    const px = lib.fontSize(size);
    const by = baseline(y, h, px);
    const parts = [];
    parts.push(rect({ x: x + 1, y: y + 1, w: w - 2, h: h - 1, fill: 'panelAlt', mode, r: 3 }));
    parts.push(rect({ x: x + 1, y: y + h - 4, w: w - 2, h: 4, fill: 'panelAlt', mode }));
    parts.push(hline({ x: x + 1, y: y + h, w: w - 2, stroke: 'border', mode }));
    let rightW = 0;
    if (right) {
      const o = { label: right.label, mode, variant: right.variant ?? 'ghost', size: chipSize, h: chipH, padX: 5 };
      rightW = chip({ x: 0, y: 0, ...o }).width;
      parts.push(chip({ x: x + w - 10 - rightW, y: y + (h - chipH) / 2, ...o }).svg);
    }
    const lab = lib.fitText(label.toUpperCase(), w - 22 - (rightW ? rightW + 8 : 0), px, { letterSpacing: ls });
    parts.push(`<text${attrs({ x: x + 12, y: by, 'font-size': px, 'font-weight': 700, 'letter-spacing': ls, fill: t.amber })}${glow(mode)}>${esc(lab)}</text>`);
    return { svg: parts.join(''), height: h + 1 };
  };

  /** "REVIEW  security + code agents" rows, pinned under a dashed rule. Returns {svg, height}. */
  const runRows = ({ x, y, w, mode, keySize, valSize, lh }) => {
    const out = [hline({ x, y, w, stroke: 'border', dash: '2 3', mode })];
    RUN_FACTS.forEach((f, i) => {
      const by = y + 16 + i * lh;
      out.push(
        `<g class="fx-fade" style="${anim({ delay: 1.7 + i * 0.12 })}">` +
          text({ x, y: by, text: f.k, size: keySize, fill: 'textFaint', letterSpacing: 0.6, mode }) +
          text({ x: x + w, y: by, text: f.v, size: valSize, fill: 'text', anchor: 'end', maxWidth: w - 64, mode }) +
          `</g>`,
      );
    });
    return { svg: out.join(''), height: 16 + (RUN_FACTS.length - 1) * lh + 6 };
  };

  /** Ship groups: square marker + caps label in a left column (or above, compact) + chips. */
  const shipGroups = ({ x, y, w, mode, labelCol, size = 'sm', labSize = 'xs', chipH, stacked = false, start = 0.85 }) => {
    const t = themes[mode];
    const S = t.spacing;
    const parts = [];
    let gy = y;
    let delay = start;
    const labPx = lib.fontSize(labSize);
    groups.forEach((g, gi) => {
      const col = t[GROUP_KEYS[gi % GROUP_KEYS.length]];
      if (stacked) {
        parts.push(rect({ x, y: gy - labPx * 0.72, w: 9, h: 9, fill: col, mode, r: 1 }));
        parts.push(text({ x: x + 15, y: gy, text: `${g.label.toUpperCase()}  ·  ${g.items.length}`, size: labPx, weight: 700, fill: 'text', letterSpacing: 0.6, maxWidth: w - 15, mode }));
        gy += 10;
        const fl = flow({ x, y: gy, items: g.items, maxWidth: w, mode, variant: 'default', start: delay, size, h: chipH });
        parts.push(fl.svg);
        gy += fl.height;
      } else {
        const chipX = x + labelCol;
        const fl = flow({ x: chipX, y: gy, items: g.items, maxWidth: w - labelCol, mode, variant: 'default', start: delay, size, h: chipH });
        const labW = labelCol - 14 - S.sm;
        const lines = wrapText(g.label.toUpperCase(), labW, labPx, { maxLines: 2 });
        parts.push(rect({ x, y: gy + 6, w: 8, h: 8, fill: col, mode, r: 1 }));
        lines.forEach((ln, li) => parts.push(text({ x: x + 14, y: r2(baseline(gy, t.chipHeight, labPx) + li * 13), text: ln, size: labPx, weight: 700, fill: 'text', letterSpacing: 0.6, maxWidth: labW, mode })));
        gy += Math.max(fl.height, t.chipHeight + (lines.length - 1) * 13);
        parts.push(fl.svg);
      }
      delay += 0.18;
      if (gi < groups.length - 1) {
        gy += stacked ? 10 : 6;
        parts.push(hline({ x, y: gy, w, stroke: 'border', dash: '2 3', mode }));
        gy += stacked ? 22 : 7;
      }
    });
    return { svg: parts.join(''), bottom: gy };
  };

  const descText =
    `Agent stack I orchestrate: ${agents.join(', ')}. Review by security and code agents; models tiered by risk. ` +
    `Stacks my agents ship in: ${groups.map((g) => `${g.label}: ${g.items.join(', ')}`).join('. ')}.`;

  /* ================= desktop ================= */
  const build = (mode) => {
    const t = themes[mode];
    const W = t.width;
    const P = t.pad;
    const inner = W - 2 * P;
    const S = t.spacing;
    const parts = [];
    let y = 14;
    const hdr = panelHeader({ x: P, y, w: inner, fkey: FKEY, label: 'Stacks', right: `${agents.length} AGENTS  →  ${toolCount} TOOLS IN ${groups.length} LAYERS`, mode });
    parts.push(hdr.svg);
    y += hdr.height + S.md;
    const top = y;

    const A = 232; // agent panel width
    const G = 14; // gutter (holds the hand-off arrow)
    const SX = P + A + G;
    const SW = inner - A - G;
    const padIn = 12;

    const stripS = titleStrip({ x: SX, y: top, w: SW, label: 'Stacks my agents ship in', right: { label: 'SHIP', variant: 'ghost' }, mode });
    const ship = shipGroups({ x: SX + padIn, y: top + stripS.height + S.md, w: SW - 2 * padIn, mode, labelCol: 86 });
    const panelH = Math.ceil(ship.bottom + S.md - top);

    const agent = [];
    const stripA = titleStrip({ x: P, y: top, w: A, label: 'Agent stack', right: { label: 'ORCHESTRATE', variant: 'amber' }, mode });
    const ay = top + stripA.height + S.md;
    const tl = tiles({ x: P + padIn, y: ay, w: A - 2 * padIn, items: agents, mode, start: 0.1 });
    agent.push(tl.svg);
    const rr = runRows({ x: P + padIn, y: 0, w: A - 2 * padIn, mode, keySize: 'xs', valSize: 'sm', lh: 17 });
    const runTop = top + panelH - S.md - rr.height;
    agent.push(runRows({ x: P + padIn, y: runTop, w: A - 2 * padIn, mode, keySize: 'xs', valSize: 'sm', lh: 17 }).svg);
    // the tagline fills the space between the tiles and the run facts, if it fits
    const capTop = ay + tl.height + S.sm;
    const tagline = String(content?.tagline ?? '').replace(/\s+/g, ' ').trim();
    const capLines = wrapText(tagline, A - 2 * padIn, 'xs');
    const capLH = 13.5;
    if (capLines.length && capTop + 10 + (capLines.length - 1) * capLH + 6 <= runTop) {
      const m = tagline.match(/^(.*[.!?])\s+([^.!?]+[.!?]?)$/);
      const hl = m ? m[1].length + 1 : tagline.length;
      let off = 0;
      capLines.forEach((ln, i) => {
        const cut = Math.max(0, Math.min(ln.length, hl - off));
        const a = ln.slice(0, cut);
        const b = ln.slice(cut);
        off += ln.length + 1;
        agent.push(
          `<text${attrs({ x: P + padIn, y: r2(capTop + 10 + i * capLH), 'font-size': t.fontSizes.xs, fill: t.textDim, class: 'fx-fade', style: anim({ delay: 1.6 + i * 0.12 }) })}>` +
            esc(a) +
            (b ? `<tspan fill="${t.text}" font-weight="700">${esc(b)}</tspan>` : '') +
            `</text>`,
        );
      });
    }

    parts.push(panel({ x: P, y: top, w: A, h: panelH, mode }), stripA.svg, ...agent);
    parts.push(panel({ x: SX, y: top, w: SW, h: panelH, mode }), stripS.svg, ship.svg);
    const my = r2(top + panelH / 2);
    const gx0 = P + A;
    parts.push(`<g class="fx-fade" style="${anim({ delay: 0.75 })}"><path${attrs({ d: `M${gx0 + 3} ${my - 5}L${gx0 + G - 3} ${my}L${gx0 + 3} ${my + 5}Z`, fill: t.amber, class: 'fx-pulse' })}/></g>`);

    return svgDoc({ width: W, height: Math.ceil(top + panelH + 16), mode, title: 'Stacks', desc: descText, body: parts.join('') });
  };

  /* ================= compact ================= */
  const buildCompact = (mode) => {
    const t = themes[mode];
    const fs = compact.fontSizes;
    const W = compact.width;
    const P = compact.pad;
    const inner = W - 2 * P;
    const padIn = 12;
    const parts = [];
    let y = 10;
    const hdr = panelHeader({ x: P, y, w: inner, fkey: FKEY, label: 'Stacks', right: `${agents.length} AGENTS · ${toolCount} TOOLS`, size: fs.sm, metaSize: fs.xs, h: compact.headerHeight, mode });
    parts.push(hdr.svg);
    y += hdr.height + 12;

    // agent panel
    const aTop = y;
    const strip = { size: fs.sm, h: 32, chipSize: fs.xs, chipH: 20 };
    const stripA = titleStrip({ x: P, y: aTop, w: inner, label: 'Agent stack', right: { label: 'ORCHESTRATE', variant: 'amber' }, mode, ...strip });
    const tl = tiles({ x: P + padIn, y: aTop + stripA.height + 12, w: inner - 2 * padIn, items: agents, mode, start: 0.1, h: 28, gap: 7, size: fs.sm });
    const rrY = aTop + stripA.height + 12 + tl.height + 14;
    const rr = runRows({ x: P + padIn, y: rrY, w: inner - 2 * padIn, mode, keySize: fs.xs, valSize: fs.sm, lh: 20 });
    const aH = Math.ceil(rrY + rr.height + 8 - aTop);
    parts.push(panel({ x: P, y: aTop, w: inner, h: aH, mode }), stripA.svg, tl.svg, rr.svg);
    // hand-off arrow (down)
    y = aTop + aH + 4;
    const ax = W / 2;
    parts.push(`<g class="fx-fade" style="${anim({ delay: 0.75 })}"><path d="M${ax - 6} ${y + 2}L${ax} ${y + 9}L${ax + 6} ${y + 2}Z" fill="${t.amber}" class="fx-pulse"/></g>`);
    y += 14;

    // ship panel
    const sTop = y;
    const stripS = titleStrip({ x: P, y: sTop, w: inner, label: 'Stacks my agents ship in', right: { label: 'SHIP', variant: 'ghost' }, mode, ...strip });
    const ship = shipGroups({ x: P + padIn, y: sTop + stripS.height + 22, w: inner - 2 * padIn, mode, size: fs.sm, labSize: fs.xs, chipH: 24, stacked: true });
    const sH = Math.ceil(ship.bottom + 12 - sTop);
    parts.push(panel({ x: P, y: sTop, w: inner, h: sH, mode }), stripS.svg, ship.svg);

    return svgDoc({ width: W, height: Math.ceil(sTop + sH + 14), mode, title: 'Stacks', desc: descText, body: parts.join('') });
  };

  return [
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-${mode}.svg`, svg: build(mode) })),
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-compact-${mode}.svg`, svg: buildCompact(mode) })),
  ];
}
