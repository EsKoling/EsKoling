# SVG style guide (for renderer modules)

Every section is a pair of SVGs, `assets/<name>-dark.svg` and `assets/<name>-light.svg`, made by
`scripts/render/<name>.mjs` (`export default function render(ctx) -> [{file, svg}, ...]`).
Start from `scripts/render/_example.mjs`. Preview a module without touching `assets/`:
`node scripts/render-all.mjs --only <name> --out <scratch dir>`.

## Hard rules (GitHub shows these through `<img>` / camo)

- No JavaScript, no `<foreignObject>`, no `<image>`, no external `href`/`url()`, no `@import`, no web fonts.
  `render-all` lints every output (`lib.lintSvg`) and refuses to write if anything fails.
- Always build the document with `lib.svgDoc(...)`: it adds `role="img"`, `<title>`, `<desc>`, the
  font stack, the motion keyframes and the reduced-motion block.
- Width is 840 (`t.width`). Height is whatever the content needs; round to an integer.
- ids must be unique inside a document. `svgDoc` reserves `fx-frame`, `fx-glow`, `fx-tex`.
  Prefix your own ids with the section name (`hero-...`). `ticker()` takes an `id` option.
- Privacy: only project codes (OPS, HRIS, TRADE, ITSM, TERM, QUANT) and the curated copy in
  `data/content.json`. Never type a client, company, person or private repo name into a renderer.
  `render-all` blocks private repo names and the local denylist, but treat that as a safety net.
- No flag/emoji glyphs inside SVGs (Windows draws flags as letters). Keep emoji in README markdown.

## Palette (`ctx.themes[mode]`, every helper accepts theme keys as colours)

| key | use |
|---|---|
| `bg` | document background (svgDoc paints it) |
| `panel` / `panelAlt` | cards / zebra rows, chip fill, inset areas |
| `border` / `borderStrong` | 1px hairlines. Default for every outline |
| `grid` | texture and chart gridlines only |
| `text` | primary copy, numbers |
| `textDim` | descriptions, secondary copy |
| `textFaint` | labels, units, timestamps, axis text (still AA) |
| `amber` | brand: function keys, section labels, project codes, highlights. One amber focus per row |
| `amberDim` | amber strokes, bars, outlines. **Not for text** |
| `amberWash` | tinted background behind amber text |
| `green` / `red` | up/down ticks, success/failure. Never decorative |
| `cyan` | sparing accent: public/link marker, cursor. At most one or two per section |
| `onAmber` | text drawn on a solid amber fill (key chips) |
| `heat[0..4]` | heatmap steps, empty -> hot. Use `lib.heatLevel(count, max)` |

The look is a quiet terminal: mostly `text`/`textDim` on dark panels, with amber used for structure
(keys, headers, codes) and green/red reserved for data. Don't fill large areas with amber.

### Light mode ("printed terminal")
- Text must reach WCAG AA (4.5:1). All text keys (`text`, `textDim`, `textFaint`, `amber`, `green`,
  `red`, `cyan`) pass on `bg`, `panel` and `panelAlt`. `amberDim`, `border`, `grid` and `heat` don't,
  so never put text in them.
- No glow in light mode. `lib.glow(mode)` returns `''` for light automatically.
- Text on a heat cell or a solid fill uses `onAmber` (on `amber`) or `text` (on `heat[0..2]`).

## Typography

- One monospace stack (`t.fontStack`). Sizes: `xs 10`, `sm 11.5`, `md 13` (body), `lg 15`, `xl 19`, `hero 26`.
- Section labels are UPPERCASE, bold, letter-spacing `t.letterSpacing.caps` (0.6px). `panelHeader` does this.
- Numbers: `fmtNumber` (1,234), `fmtCompact` (1.2k), `fmtPct`, `fmtSigned` (+12 / −3), `fmtDate` (08 DEC 2026).
  Right-align numeric columns (`anchor: 'end'`). `svgDoc` turns on tabular figures.
- Vertical centring: `y = lib.baseline(boxY, boxH, size)`.

## Text overflow (glyph width varies 0.55 to 0.62em between platforms)

- Plan with `textWidth` (0.6em). Check fit with `textWidthMax` (0.62em).
- Any text whose length depends on data or copy gets a `maxWidth` (`text({maxWidth})` truncates with
  an ellipsis) or goes through `fitText` / `wrapText(str, width, size, {maxLines})`.
- Keep at least 8px between a text column's maxWidth and the next column or the panel edge.
- `chip()` sizes itself from the worst-case width and centres its label. Use `chipRow()` to wrap.
- Don't right-pad by counting spaces. Position columns with explicit x.

## Layout rhythm

- Outer padding `t.pad` = 20 on left and right. Spacing scale (4px base): `xs 4, sm 8, md 12, lg 16, xl 24, xxl 32`.
- Start the first header strip at y = 14. Leave `md` (12) between a header and its content and
  `lg`/`xl` between blocks. Bottom padding is at least 16.
- Rows: `t.rowHeight` 22. Zebra with `panelAlt` on odd rows. Chips: 20 high, 6 gap.
- Corner radius: frame 6, panels 4, chips 3, key chips 2 (`t.radius`). Nothing rounder.
- Hairlines: snap 1px strokes to .5 (`hline`/`vline`/`panel` do it for you).

## Header strip (every section starts with one)

```js
const hdr = lib.panelHeader({ x: t.pad, y: 14, w: t.width - 2 * t.pad, fkey: '3', label: 'Selected work', right: 'SYNC 08 DEC 2026 06:00 WIB', mode });
body += hdr.svg; y = 14 + hdr.height + t.spacing.md;
```
This draws a solid amber key chip with the section number, the UPPERCASE amber label (`go: true` appends `<GO>`),
optional faint right-aligned meta, a hairline and a short amber accent. Number the keys in page order:
1 Hero, 2 About, 3 Selected work, 4 How I build, 5 Stacks, 6 Activity, 7 Contact.

## Animation (CSS only)

- **The static CSS of an animated element is its final state.** Keyframes describe only how it gets
  there, with `animation-fill-mode: both`, so the reduced-motion block (`animation: none`) shows the
  finished picture.
- Use the built-in classes and set timing per element with `style="${lib.anim({ delay, dur, steps })}"`:
  `fx-fade`, `fx-rise`, `fx-type` (typing cover), `fx-blink`, `fx-pulse`, `fx-draw` (path with `pathLength="1"`),
  `fx-grow` (bars from the bottom), `fx-growx` (bars from the left).
- Helpers: `typeText()` gives you a typed line plus `end` seconds for chaining. Keep `caret` lines short (≤ 28 chars).
  `ticker()` is a seamless looping tape: put its `css` into `svgDoc({style})`.
- Animate only `opacity` and `transform`. Don't animate `width`, `x`, `d` or other geometry (Safari is unreliable).
- A CSS transform animation **replaces** the element's `transform` attribute. Put positioning on a
  wrapper `<g transform>` and the animation class on a child. For scale animations set `transform-box: fill-box`
  (the fx classes already do).
- Choreograph the whole intro in about 6s or less. After that only infinite, quiet loops: ticker, caret blink,
  live-dot pulse. Stagger lists by `t.motion.stagger` (0.08s).
- No SMIL unless CSS can't do it; the reduced-motion block can't stop SMIL.
- Avoid filters on animated elements, and put `glow()` only on a few amber labels in dark mode.

## Checking your work

Screenshot both modes in headless Chrome (window height = SVG height) and look at them:
- the final state (`--virtual-time-budget=12000`)
- reduced motion (`--force-prefers-reduced-motion`)
Look for clipped or overflowing text, collisions, and contrast in light mode.
