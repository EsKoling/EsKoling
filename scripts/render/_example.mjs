// Reference renderer (ignored by render-all because of the leading "_").
// Shows the intended shape of a section module: one build(mode) function, both modes out.
// Preview it with:
//   node scripts/render-all.mjs --only _example --out <scratch dir>

const NAME = 'example';

export default function render(ctx) {
  const { lib, themes } = ctx;
  const { svgDoc, panelHeader, panel, text, chipRow, sparkline, typeText, ticker, delta, fmtNumber, baseline, textWidthMax, glow, esc } = lib;

  const build = (mode) => {
    const t = themes[mode];
    const W = t.width;
    const P = t.pad;
    const inner = W - 2 * P;
    const parts = [];
    let y = 14;

    // 1. function-key header strip
    const hdr = panelHeader({ x: P, y, w: inner, fkey: '1', label: 'Selected work', right: 'SYNC 08 DEC 2026 06:00 WIB', mode });
    parts.push(hdr.svg);
    y += hdr.height + t.spacing.md;

    // 2. a typed command line (final state = full text)
    const cmd = typeText({ x: P, y: y + 12, prefix: '>', text: 'ship OPS --milestone M19', mode, start: 0.3, caret: true });
    parts.push(cmd.svg);
    y += 26;

    // 3. a panel with a watchlist-style row: code, one-liner, count + tick, sparkline
    const rowH = t.rowHeight;
    const pH = rowH * 2 + 8;
    parts.push(panel({ x: P, y, w: inner, h: pH, mode }));
    const rows = [
      { code: 'OPS', line: 'Logistics TMS for a trading group', n: 1234, d: 18, w: [2, 4, 3, 6, 5, 9, 7, 12, 10, 14, 11, 15, 13, 18, 16, 21] },
      { code: 'TERM', line: 'Market terminal, open source', n: 312, d: -4, w: [6, 5, 7, 4, 8, 6, 5, 3, 4, 6, 2, 3, 5, 2, 3, 1] },
    ];
    rows.forEach((r, i) => {
      const ry = y + 4 + i * rowH;
      if (i % 2 === 1) parts.push(lib.rect({ x: P + 1, y: ry, w: inner - 2, h: rowH, fill: 'panelAlt', mode }));
      const by = baseline(ry, rowH, 'md');
      parts.push(`<text x="${P + 12}" y="${by}" font-size="${t.fontSizes.md}" font-weight="700" fill="${t.amber}"${glow(mode)}>${esc(r.code)}</text>`);
      // description column gets an explicit maxWidth so it can never overflow
      parts.push(text({ x: P + 70, y: by, text: r.line, size: 'md', fill: 'textDim', maxWidth: 400, mode }));
      const dl = delta(r.d);
      parts.push(text({ x: P + 600, y: by, text: fmtNumber(r.n), anchor: 'end', mode }));
      parts.push(text({ x: P + 612, y: by, text: `${dl.glyph} ${dl.label}`, size: 'sm', fill: dl.fill, mode }));
      parts.push(sparkline(r.w, { x: W - P - 12 - 110, y: ry + 3, w: 110, h: rowH - 6, mode, trend: true }));
    });
    y += pH + t.spacing.md;

    // 4. chips
    const chips = chipRow({ x: P, y, items: [{ label: 'Claude Code', variant: 'amber', prefix: '◆' }, 'T3 Code', 'MCP + skills', { label: 'public', variant: 'cyan' }, { label: 'In production', variant: 'green', prefix: '●' }], mode });
    parts.push(chips.svg);
    y += chips.height + t.spacing.md;

    // 5. ticker tape (seamless loop); its css goes into svgDoc({style})
    const tk = ticker({ x: 0, y, w: W, h: 24, items: ['TypeScript', 'Next.js', 'PostgreSQL', 'Python', 'Docker', 'Playwright'], mode });
    parts.push(tk.svg);
    y += 24;

    return svgDoc({
      width: W,
      height: y,
      mode,
      title: 'Example section',
      desc: 'Reference strip showing the shared header, typed command, watchlist rows, chips and ticker.',
      style: tk.css,
      body: parts.join(''),
    });
  };

  return ['dark', 'light'].map((mode) => ({ file: `${NAME}-${mode}.svg`, svg: build(mode) }));
}
