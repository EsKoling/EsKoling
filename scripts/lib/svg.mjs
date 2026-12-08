// SVG primitives shared by every renderer in scripts/render/.
// Output is plain strings. Everything here is safe for GitHub's <img>/camo pipeline:
// no JavaScript, no external references, no <foreignObject>, no web fonts.
// See scripts/lib/STYLE.md for the rules these helpers encode.

import { themes, tokens, fontStack } from './theme.mjs';

export { fontStack, themes, tokens };

/* ------------------------------------------------------------------ */
/* basics                                                              */
/* ------------------------------------------------------------------ */

/** Resolve a mode name ('dark' | 'light') or a theme object to a theme object. */
export function theme(mode) {
  if (mode && typeof mode === 'object') return mode;
  const t = themes[mode];
  if (!t) throw new Error(`unknown mode "${mode}" (expected dark | light)`);
  return t;
}

/** Escape text for use in SVG text nodes and attribute values. */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Round to at most 2 decimals so the markup stays small and diff-stable. */
export const r2 = (n) => Math.round(n * 100) / 100;

/** Resolve a size token ('xs'..'hero') or a number to px. */
export function fontSize(size = 'md') {
  return typeof size === 'number' ? size : tokens.fontSizes[size] ?? tokens.fontSizes.md;
}

/**
 * Width of a string in monospace "cells": ASCII/Latin = 1, CJK/emoji = 2,
 * combining marks / variation selectors / ZWJ = 0.
 */
export function cells(str) {
  let n = 0;
  for (const ch of String(str ?? '')) {
    const cp = ch.codePointAt(0);
    if ((cp >= 0x300 && cp <= 0x36f) || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) continue;
    if (
      (cp >= 0x1100 && cp <= 0x115f) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0x1f000 && cp <= 0x1faff)
    )
      n += 2;
    else n += 1;
  }
  return n;
}

/**
 * Estimated rendered width (px) of `str` at `size`. Uses the 0.6em planning width.
 * Pass {max:true} (or use textWidthMax) for the worst case (0.62em) when checking fit.
 */
export function textWidth(str, size = 'md', { max = false, letterSpacing = 0 } = {}) {
  const px = fontSize(size);
  const n = cells(str);
  const cw = max ? tokens.charWidthMax : tokens.charWidth;
  return r2(n * px * cw + Math.max(0, n - 1) * letterSpacing);
}

/** Worst-case width (0.62em): use this to decide whether text fits a box. */
export const textWidthMax = (str, size = 'md', opts = {}) => textWidth(str, size, { ...opts, max: true });

/** How many monospace cells fit in `width` px at `size` (worst case). */
export function maxChars(width, size = 'md', letterSpacing = 0) {
  const px = fontSize(size);
  return Math.max(0, Math.floor((width + letterSpacing) / (px * tokens.charWidthMax + letterSpacing)));
}

/** Truncate `str` with an ellipsis so it fits `width` px at `size` (worst-case metrics). */
export function fitText(str, width, size = 'md', { ellipsis = '…', letterSpacing = 0 } = {}) {
  const s = String(str ?? '');
  const limit = maxChars(width, size, letterSpacing);
  if (cells(s) <= limit) return s;
  let out = '';
  let used = 0;
  for (const ch of s) {
    const c = cells(ch);
    if (used + c > limit - cells(ellipsis)) break;
    out += ch;
    used += c;
  }
  return out.trimEnd() + ellipsis;
}

/** Greedy word-wrap to lines that fit `width` px at `size` (worst-case metrics). */
export function wrapText(str, width, size = 'md', { maxLines = Infinity } = {}) {
  const limit = maxChars(width, size);
  const words = String(str ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (cells(next) <= limit) line = next;
    else {
      if (line) lines.push(line);
      line = cells(w) > limit ? fitText(w, width, size) : w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = fitText(`${kept[maxLines - 1]} ${lines[maxLines]}`, width, size);
    return kept;
  }
  return lines;
}

/** Baseline y that vertically centres a single line of `size` text in a box. */
export function baseline(boxY, boxH, size = 'md') {
  return r2(boxY + boxH / 2 + fontSize(size) * 0.35);
}

/* ------------------------------------------------------------------ */
/* number formatting                                                   */
/* ------------------------------------------------------------------ */

/** 12345 -> "12,345" */
export function fmtNumber(n, digits = 0) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 1234 -> "1.2k", 1250000 -> "1.3M" */
export function fmtCompact(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  const a = Math.abs(v);
  if (a >= 1e6) return `${r1(v / 1e6)}M`;
  if (a >= 1e4) return `${Math.round(v / 1e3)}k`;
  if (a >= 1e3) return `${r1(v / 1e3)}k`;
  return String(Math.round(v));
}
const r1 = (x) => (Math.round(x * 10) / 10).toString();

/** 0.873 -> "87%" (digits = decimals) */
export function fmtPct(x, digits = 0) {
  if (x == null || Number.isNaN(Number(x))) return '—';
  return `${(Number(x) * 100).toFixed(digits)}%`;
}

/** Signed change: 12 -> "+12", -3 -> "−3" (true minus sign), 0 -> "0" */
export function fmtSigned(n) {
  const v = Number(n) || 0;
  return v > 0 ? `+${fmtNumber(v)}` : v < 0 ? `−${fmtNumber(-v)}` : '0';
}

/** "2026-12-08" -> "08 DEC 2026" (terminal date style, UTC-safe) */
export function fmtDate(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(iso);
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getUTCMonth()];
  return `${String(d.getUTCDate()).padStart(2, '0')} ${mon} ${d.getUTCFullYear()}`;
}

/* ------------------------------------------------------------------ */
/* element builders (return markup strings)                            */
/* ------------------------------------------------------------------ */

/** Serialize an attribute object; skips null/undefined/false. */
export function attrs(obj = {}) {
  return Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => ` ${k}="${esc(typeof v === 'number' ? r2(v) : v)}"`)
    .join('');
}

/**
 * <text>. Escapes content; truncates to maxWidth when given.
 * fill accepts a theme key ('amber', 'textDim', ...) or a literal colour.
 */
export function text({
  x,
  y,
  text: content,
  mode = 'dark',
  size = 'md',
  fill = 'text',
  weight,
  anchor,
  maxWidth,
  letterSpacing,
  opacity,
  cls,
  style,
  extra = {},
}) {
  const t = theme(mode);
  const px = fontSize(size);
  const s = maxWidth ? fitText(content, maxWidth, px, { letterSpacing: letterSpacing || 0 }) : String(content ?? '');
  return `<text${attrs({
    x,
    y,
    'font-size': px,
    fill: t[fill] ?? fill,
    'font-weight': weight,
    'text-anchor': anchor,
    'letter-spacing': letterSpacing,
    opacity,
    class: cls,
    style,
    ...extra,
  })}>${esc(s)}</text>`;
}

/** <rect>. fill/stroke accept theme keys. Strokes default to crisp 1px. */
export function rect({ x, y, w, h, r = 0, fill = 'none', stroke, strokeWidth = 1, mode = 'dark', opacity, cls, style, extra = {} }) {
  const t = theme(mode);
  return `<rect${attrs({
    x,
    y,
    width: Math.max(0, w),
    height: Math.max(0, h),
    rx: r || undefined,
    fill: t[fill] ?? fill,
    stroke: stroke ? t[stroke] ?? stroke : undefined,
    'stroke-width': stroke ? strokeWidth : undefined,
    opacity,
    class: cls,
    style,
    ...extra,
  })}/>`;
}

/** Straight line. Snap to .5 for crisp 1px hairlines: line({x1:20,y1:40.5,...}). */
export function line({ x1, y1, x2, y2, stroke = 'border', width = 1, dash, mode = 'dark', opacity, cls, style }) {
  const t = theme(mode);
  return `<line${attrs({
    x1,
    y1,
    x2,
    y2,
    stroke: t[stroke] ?? stroke,
    'stroke-width': width,
    'stroke-dasharray': dash,
    opacity,
    class: cls,
    style,
  })}/>`;
}

/** Horizontal hairline at integer y (rendered crisp on y+0.5). */
export const hline = ({ x, y, w, ...o }) => line({ x1: x, y1: Math.floor(y) + 0.5, x2: x + w, y2: Math.floor(y) + 0.5, ...o });

/** Vertical hairline at integer x. */
export const vline = ({ x, y, h, ...o }) => line({ x1: Math.floor(x) + 0.5, y1: y, x2: Math.floor(x) + 0.5, y2: y + h, ...o });

/** A card/panel: panel fill + 1px border, small radius. Coordinates are the outer box. */
export function panel({ x, y, w, h, mode = 'dark', fill = 'panel', stroke = 'border', r = tokens.radius.panel, cls, style }) {
  return rect({ x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1, r, fill, stroke, mode, cls, style });
}

/** Optional glow attribute: ` filter="url(#fx-glow)"` in dark mode, '' in light. Use on amber headline text only. */
export function glow(mode = 'dark') {
  return theme(mode).glow ? ' filter="url(#fx-glow)"' : '';
}

/**
 * Bloomberg function-key header strip:  [1] SELECTED WORK ··········· right meta
 * Returns {svg, height}. `y` is the top of the strip. Draws a hairline under it.
 */
export function panelHeader({ x, y, w, label, fkey, mode = 'dark', right, rightFill = 'textFaint', go = false, rule = true, size, metaSize, h: hh }) {
  const t = theme(mode);
  const h = hh ?? tokens.headerHeight;
  const keySize = size ?? tokens.fontSizes.sm;
  const labSize = size ?? tokens.fontSizes.sm;
  const mSize = metaSize ?? tokens.fontSizes.xs;
  const ls = tokens.letterSpacing.caps;
  const by = baseline(y, h, labSize);
  const parts = [];
  let cx = x;
  if (fkey != null && fkey !== '') {
    const kt = String(fkey);
    const kw = Math.max(18, textWidthMax(kt, keySize) + 10);
    const kh = Math.round(keySize * 1.4);
    parts.push(rect({ x: cx, y: y + (h - kh) / 2, w: kw, h: kh, r: tokens.radius.key, fill: 'amber', mode }));
    parts.push(text({ x: cx + kw / 2, y: baseline(y + (h - kh) / 2, kh, keySize), text: kt, size: keySize, fill: 'onAmber', weight: 700, anchor: 'middle', mode }));
    cx += kw + 8;
  }
  const rightText = right ? String(right) : '';
  const rightW = rightText ? textWidthMax(rightText, mSize) + 12 : 0;
  const goText = go ? ' <GO>' : '';
  const labelMax = x + w - cx - rightW;
  const lab = fitText(String(label).toUpperCase() + goText, labelMax, labSize, { letterSpacing: ls });
  parts.push(`<text${attrs({ x: cx, y: by, 'font-size': labSize, 'font-weight': 700, 'letter-spacing': ls, fill: t.amber })}${glow(mode)}>${esc(lab)}</text>`);
  if (rightText) {
    parts.push(text({ x: x + w, y: by, text: rightText, size: mSize, fill: rightFill, anchor: 'end', mode, letterSpacing: 0.3 }));
  }
  if (rule) {
    parts.push(hline({ x, y: y + h, w, stroke: 'border', mode }));
    // amber accent under the key chip and the whole label (same cue in every section)
    const accentW = Math.min(w, Math.ceil(cx - x + textWidthMax(lab, labSize, { letterSpacing: ls })));
    parts.push(rect({ x, y: y + h - 1, w: accentW, h: 2, fill: 'amber', mode }));
  }
  return { svg: `<g class="hdr">${parts.join('')}</g>`, height: h + 1 };
}

const CHIP_VARIANTS = {
  // fill, stroke, text
  default: ['panelAlt', 'border', 'textDim'],
  amber: ['amberWash', 'amberDim', 'amber'],
  solid: ['amber', 'amber', 'onAmber'],
  ghost: ['none', 'border', 'textDim'],
  green: ['panelAlt', 'border', 'green'],
  cyan: ['panelAlt', 'border', 'cyan'],
  red: ['panelAlt', 'border', 'red'],
};

/**
 * Text chip (pill-ish tag, radius 3). Returns {svg, width, height}.
 * Width is computed from worst-case glyph width so the label never overflows.
 * `prefix` is an optional glyph (e.g. '◆', '●') drawn in amber before the label.
 */
export function chip({ x, y, label, mode = 'dark', variant = 'default', size = 'sm', h = tokens.chipHeight, padX = 7, prefix, maxWidth, weight }) {
  const t = theme(mode);
  const [f, s, c] = CHIP_VARIANTS[variant] ?? CHIP_VARIANTS.default;
  const px = fontSize(size);
  const pre = prefix ? `${prefix} ` : '';
  let lab = String(label);
  if (maxWidth) lab = fitText(lab, maxWidth - padX * 2 - textWidthMax(pre, px), px);
  const width = Math.ceil(textWidthMax(pre + lab, px) + padX * 2);
  const ty = baseline(y, h, px);
  const preSvg = prefix ? `<tspan fill="${variant === 'solid' ? t.onAmber : t.amber}">${esc(pre)}</tspan>` : '';
  const svg =
    `<g class="chip">` +
    rect({ x: x + 0.5, y: y + 0.5, w: width - 1, h: h - 1, r: tokens.radius.chip, fill: f, stroke: s, mode }) +
    // centred so the worst-case width slack is split evenly on both sides
    `<text${attrs({ x: x + width / 2, y: ty, 'font-size': px, fill: t[c], 'font-weight': weight, 'text-anchor': 'middle' })}>${preSvg}${esc(lab)}</text>` +
    `</g>`;
  return { svg, width, height: h };
}

/**
 * Lay out chips left-to-right, wrapping at maxWidth. Returns {svg, width, height, rows}.
 * items: strings or chip option objects ({label, variant, prefix}).
 */
export function chipRow({ x, y, items, mode = 'dark', maxWidth = tokens.width - 2 * tokens.pad, gap = 6, rowGap = 6, variant = 'default', size = 'sm', h = tokens.chipHeight }) {
  let cx = x;
  let cy = y;
  let rows = 1;
  let widest = 0;
  const out = [];
  for (const it of items) {
    const o = typeof it === 'string' ? { label: it } : it;
    const probe = chip({ x: 0, y: 0, mode, variant, size, h, ...o });
    if (cx > x && cx + probe.width > x + maxWidth) {
      cx = x;
      cy += h + rowGap;
      rows += 1;
    }
    const c = chip({ x: cx, y: cy, mode, variant, size, h, ...o });
    out.push(c.svg);
    cx += c.width + gap;
    widest = Math.max(widest, cx - gap - x);
  }
  return { svg: out.join(''), width: widest, height: cy - y + h, rows };
}

/* ------------------------------------------------------------------ */
/* data marks                                                          */
/* ------------------------------------------------------------------ */

/** Points + path data for a sparkline inside a w×h box (origin top-left). */
export function sparkPath(values, w, h, pad = 2) {
  const v = (values ?? []).map((n) => Number(n) || 0);
  if (v.length === 0) return { d: '', area: '', points: [] };
  const max = Math.max(...v);
  const min = Math.min(0, ...v);
  const span = max - min || 1;
  const n = v.length;
  const pts = v.map((val, i) => [
    r2(n === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (n - 1)),
    r2(h - pad - ((val - min) / span) * (h - 2 * pad)),
  ]);
  const d = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join('');
  const area = `${d}L${pts[n - 1][0]} ${h}L${pts[0][0]} ${h}Z`;
  return { d, area, points: pts };
}

/**
 * Sparkline group at (x,y) sized w×h: 1.25px line, faint area fill, end dot.
 * Colour defaults to amber; pass color:'green'/'red'/literal. Returns markup string.
 * `trend:true` colours the line green/red by comparing the last value with the first half average.
 */
export function sparkline(values, { x = 0, y = 0, w = 80, h = 18, color, mode = 'dark', strokeWidth = 1.25, area = true, dot = true, trend = false, cls } = {}) {
  const t = theme(mode);
  const { d, area: a, points } = sparkPath(values, w, h);
  if (!d) return '';
  let col = color;
  if (!col && trend) {
    const v = values.map(Number);
    const half = v.slice(0, Math.ceil(v.length / 2));
    const avg = half.reduce((s, n) => s + n, 0) / (half.length || 1);
    col = v[v.length - 1] >= avg ? 'green' : 'red';
  }
  const c = t[col ?? 'amber'] ?? col;
  const [lx, ly] = points[points.length - 1];
  return (
    `<g transform="translate(${r2(x)} ${r2(y)})"${cls ? ` class="${esc(cls)}"` : ''}>` +
    (area ? `<path d="${a}" fill="${c}" opacity="${t.mode === 'dark' ? 0.12 : 0.1}"/>` : '') +
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${strokeWidth}" stroke-linejoin="round" stroke-linecap="round"/>` +
    (dot ? `<circle cx="${lx}" cy="${ly}" r="1.9" fill="${c}"/>` : '') +
    `</g>`
  );
}

/** Horizontal bar (track + value). value/max in any units. Returns markup. */
export function bar({ x, y, w, h = 6, value, max, mode = 'dark', fill = 'amber', track = 'panelAlt', r = 1 }) {
  const frac = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    rect({ x, y, w, h, r, fill: track, mode }) +
    (frac > 0 ? rect({ x, y, w: Math.max(1, r2(w * frac)), h, r, fill, mode }) : '')
  );
}

/** Up/down tick: {glyph:'▲'|'▼'|'■', fill:'green'|'red'|'textFaint', label:'+12'} */
export function delta(value) {
  const v = Number(value) || 0;
  if (v > 0) return { glyph: '▲', fill: 'green', label: fmtSigned(v) };
  if (v < 0) return { glyph: '▼', fill: 'red', label: fmtSigned(v) };
  return { glyph: '■', fill: 'textFaint', label: '0' };
}

/** Heat level 0..4 for a count, given the max (or explicit thresholds [t1,t2,t3,t4]). */
export function heatLevel(count, maxOrThresholds) {
  const c = Number(count) || 0;
  if (c <= 0) return 0;
  if (Array.isArray(maxOrThresholds)) {
    const th = maxOrThresholds;
    return c >= th[3] ? 4 : c >= th[2] ? 3 : c >= th[1] ? 2 : 1;
  }
  const m = Number(maxOrThresholds) || 1;
  return Math.max(1, Math.min(4, Math.ceil((c / m) * 4)));
}

/** Small status dot (live marker). Pulses if `pulse` (CSS fx-pulse). */
export function dot({ x, y, r = 3, fill = 'green', mode = 'dark', pulse = false, delay = 0 }) {
  const t = theme(mode);
  return `<circle${attrs({ cx: x, cy: y, r, fill: t[fill] ?? fill, class: pulse ? 'fx-pulse' : undefined, style: pulse && delay ? `animation-delay:${delay}s` : undefined })}/>`;
}

/* ------------------------------------------------------------------ */
/* motion                                                              */
/* ------------------------------------------------------------------ */

/**
 * Reduced-motion block. Rule: the *static* CSS of every animated element is its FINAL
 * state; animations only describe how it got there (fill-mode: both). Turning them off
 * therefore shows the finished picture.
 */
export const reducedMotionCss =
  '@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation:none!important;transition:none!important}}';

/**
 * Keyframe library available in every svgDoc (prefix fx-). Use the classes, then set
 * timing per element with anim({delay, dur}) / style="animation-delay:..".
 *   .fx-fade   opacity 0 -> 1
 *   .fx-rise   fade + 4px rise
 *   .fx-type   typing cover: a bg-coloured rect that collapses to the right with steps()
 *   .fx-blink  caret blink (infinite)
 *   .fx-pulse  soft opacity pulse (infinite) for live dots
 *   .fx-draw   stroke draw-on for paths (needs pathLength="1")
 *   .fx-grow   scaleY from the bottom (bars)
 *   .fx-growx  scaleX from the left (horizontal bars)
 */
export function motionCss({ ease = tokens.motion.ease } = {}) {
  return [
    `@keyframes fx-fade{from{opacity:0}to{opacity:1}}`,
    `@keyframes fx-rise{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`,
    `@keyframes fx-type{from{transform:scaleX(1)}to{transform:scaleX(0)}}`,
    `@keyframes fx-blink{0%,49.9%{opacity:1}50%,100%{opacity:0}}`,
    `@keyframes fx-pulse{0%,100%{opacity:1}50%{opacity:.35}}`,
    `@keyframes fx-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}`,
    `@keyframes fx-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}`,
    `@keyframes fx-growx{from{transform:scaleX(0)}to{transform:scaleX(1)}}`,
    `.fx-fade{animation:fx-fade .45s ${ease} both}`,
    `.fx-rise{animation:fx-rise .45s ${ease} both}`,
    `.fx-type{transform-box:fill-box;transform-origin:100% 50%;transform:scaleX(0);animation:fx-type 1s steps(10,end) both}`,
    `.fx-blink{animation:fx-blink 1.06s step-end infinite}`,
    `.fx-pulse{animation:fx-pulse 2.4s ease-in-out infinite}`,
    `.fx-draw{stroke-dasharray:1;stroke-dashoffset:0;animation:fx-draw 1.2s ${ease} both}`,
    `.fx-grow{transform-box:fill-box;transform-origin:50% 100%;animation:fx-grow .6s ${ease} both}`,
    `.fx-growx{transform-box:fill-box;transform-origin:0 50%;animation:fx-growx .6s ${ease} both}`,
  ].join('');
}

/** Inline style string for timing overrides: anim({delay:1.2, dur:.4}) -> "animation-delay:1.2s;animation-duration:.4s" */
export function anim({ delay, dur, steps, iter, ease } = {}) {
  const p = [];
  if (delay != null) p.push(`animation-delay:${r2(delay)}s`);
  if (dur != null) p.push(`animation-duration:${r2(dur)}s`);
  if (steps != null) p.push(`animation-timing-function:steps(${steps},end)`);
  else if (ease) p.push(`animation-timing-function:${ease}`);
  if (iter != null) p.push(`animation-iteration-count:${iter}`);
  return p.join(';');
}

/**
 * Typewriter line. Draws the text, then a cover rect in `bg` that collapses with steps().
 * Final (static / reduced-motion) state: full text visible.
 * Returns {svg, end, width}: `end` = seconds when typing finishes, for chaining.
 * `bg` must be the theme key / colour of whatever is behind the text (default 'bg').
 * caret: 'end' draws a blinking block caret after the text once typing is done
 * (positioned with the 0.6em estimate, so keep caret lines short: <= ~28 chars).
 * texture: when bg is 'bg', also paint the svgDoc texture on the cover (set false if svgDoc texture:'none').
 */
export function typeText({ x, y, text: content, mode = 'dark', size = 'md', fill = 'text', weight, start = 0, cps = 28, bg = 'bg', caret = false, prefix, prefixFill = 'amber', texture = true }) {
  const t = theme(mode);
  const px = fontSize(size);
  const pre = prefix ? `${prefix} ` : '';
  const s = String(content ?? '');
  const n = Math.max(1, cells(s));
  const dur = r2(n / cps);
  const preW = prefix ? textWidth(pre, px) : 0;
  // cover starts at the narrowest plausible prefix width and steps ~0.58em per character,
  // so glyph-width differences between platforms only cause sub-pixel peeking, never overflow
  const coverX = x + (prefix ? cells(pre) * px * 0.54 : 0) - 1;
  // must always cover the worst-case (0.62em) text width
  const coverW = Math.max(n * px * 0.58, textWidthMax(pre + s, px) - (coverX - x)) + 3;
  const top = y - px * 0.95;
  const hgt = px * 1.35;
  const parts = [];
  parts.push(
    `<text${attrs({ x, y, 'font-size': px, fill: t[fill] ?? fill, 'font-weight': weight })}>` +
      (prefix ? `<tspan fill="${t[prefixFill] ?? prefixFill}">${esc(pre)}</tspan>` : '') +
      `${esc(s)}</text>`,
  );
  // cover = bg fill + the document texture, so the hidden part is indistinguishable from background
  parts.push(
    `<g class="fx-type" style="${anim({ delay: start, dur, steps: n })}">` +
      rect({ x: coverX, y: top, w: coverW, h: hgt, fill: bg, mode }) +
      (bg === 'bg' && texture ? rect({ x: coverX, y: top, w: coverW, h: hgt, fill: 'url(#fx-tex)', mode }) : '') +
      `</g>`,
  );
  if (caret) {
    const cx = x + preW + textWidth(s, px) + 2;
    // outer <g> fades the caret in when typing ends; inner rect blinks (opacities multiply)
    parts.push(
      `<g class="fx-fade" style="${anim({ delay: start + dur, dur: 0.01 })}">` +
        rect({ x: cx, y: y - px * 0.8, w: px * 0.55, h: px * 0.95, fill: 'amber', mode, cls: 'fx-blink', opacity: 0.9, style: anim({ delay: start + dur }) }) +
        `</g>`,
    );
  }
  return { svg: parts.join(''), end: r2(start + dur), width: textWidth(pre + s, px) };
}

/**
 * Seamless horizontal ticker tape. Items are laid out at fixed x positions (worst-case
 * glyph widths + gap), so the loop seam is exact on every platform.
 * Returns {svg, css, period, contentWidth}. Put `css` into svgDoc({style}).
 * items: strings or {label, fill}. sep: glyph drawn between items.
 */
export function ticker({ x, y, w, h = 24, items, mode = 'dark', size = 'sm', gap = 28, sep = '◆', speed = 40, id = 'tk', fill = 'textDim', sepFill = 'amber', bg = 'panel', border = true }) {
  const t = theme(mode);
  const px = fontSize(size);
  const norm = items.map((it) => (typeof it === 'string' ? { label: it } : it));
  const layoutOnce = (offset) => {
    const out = [];
    let cx = offset;
    for (const it of norm) {
      out.push(`<text x="${r2(cx)}" fill="${t[it.fill ?? fill] ?? it.fill}">${esc(it.label)}</text>`);
      cx += textWidthMax(it.label, px) + gap / 2;
      out.push(`<text x="${r2(cx - px * 0.3)}" fill="${t[sepFill] ?? sepFill}" font-size="${r2(px * 0.7)}">${esc(sep)}</text>`);
      cx += gap / 2;
    }
    return { out, width: cx - offset };
  };
  let { width: unit } = layoutOnce(0);
  const reps = Math.max(1, Math.ceil(w / unit));
  const contentWidth = Math.ceil(unit * reps);
  const textNodes = [];
  for (let k = 0; k < reps * 2; k++) textNodes.push(...layoutOnce(k * unit).out);
  const period = r2(contentWidth / speed);
  const by = baseline(0, h, px);
  const css =
    `@keyframes ${id}-scroll{from{transform:translateX(0)}to{transform:translateX(-${contentWidth}px)}}` +
    `.${id}-track{animation:${id}-scroll ${period}s linear infinite}`;
  const svg =
    `<g transform="translate(${r2(x)} ${r2(y)})">` +
    `<clipPath id="${id}-clip"><rect width="${r2(w)}" height="${r2(h)}"/></clipPath>` +
    rect({ x: 0, y: 0, w, h, fill: bg, mode }) +
    (border ? hline({ x: 0, y: 0, w, mode }) + hline({ x: 0, y: h - 1, w, mode }) : '') +
    // baseline offset lives on a wrapper; the animated track itself has no transform attribute
    // (a CSS transform animation replaces the element's transform attribute).
    `<g clip-path="url(#${id}-clip)"><g transform="translate(0 ${by})" font-size="${px}"><g class="${id}-track">` +
    `${textNodes.join('')}</g></g></g>` +
    `</g>`;
  return { svg, css, period, contentWidth };
}

/* ------------------------------------------------------------------ */
/* document                                                            */
/* ------------------------------------------------------------------ */

/** Base CSS present in every document. */
export function baseCss(mode = 'dark') {
  const t = theme(mode);
  return (
    `svg{font-family:${fontStack};font-variant-numeric:tabular-nums}` +
    `text{font-family:${fontStack};white-space:pre}` +
    `.dim{fill:${t.textDim}}.faint{fill:${t.textFaint}}.amb{fill:${t.amber}}.up{fill:${t.green}}.dn{fill:${t.red}}.cy{fill:${t.cyan}}` +
    `.b{font-weight:700}.caps{letter-spacing:${tokens.letterSpacing.caps}px}`
  );
}

/**
 * Complete standalone SVG document.
 *   width   default 840 (always 840 for README sections)
 *   height  required
 *   mode    'dark' | 'light'
 *   title / desc   accessible name + description (role="img")
 *   style   extra CSS (appended after base + motion CSS, before reduced-motion block)
 *   defs    extra <defs> content (gradients, clipPaths)
 *   body    markup string
 *   frame   true -> rounded bg with 1px border; false -> full-bleed bg, no border
 *   texture 'scanlines' | 'grid' | 'none'  (very subtle, drawn under the body)
 *   bg      theme key for the background fill (default 'bg')
 */
export function svgDoc({ width = tokens.width, height, mode = 'dark', title = '', desc = '', style = '', defs = '', body = '', frame = true, texture = 'scanlines', bg = 'bg' }) {
  if (!height) throw new Error('svgDoc: height is required');
  const t = theme(mode);
  const W = r2(width);
  const H = r2(height);
  const R = frame ? tokens.radius.outer : 0;
  const defsParts = [`<clipPath id="fx-frame"><rect width="${W}" height="${H}" rx="${R}"/></clipPath>`];
  if (t.glow) {
    defsParts.push(
      `<filter id="fx-glow" x="-10%" y="-60%" width="120%" height="220%" color-interpolation-filters="sRGB">` +
        `<feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="b"/>` +
        `<feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 .45 0" result="g"/>` +
        `<feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    );
  }
  let textureSvg = '';
  if (texture === 'scanlines') {
    defsParts.push(
      `<pattern id="fx-tex" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="${t.text}" opacity="${t.textureOpacity}"/></pattern>`,
    );
    textureSvg = `<rect width="${W}" height="${H}" fill="url(#fx-tex)"/>`;
  } else if (texture === 'grid') {
    defsParts.push(
      `<pattern id="fx-tex" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="${t.grid}" stroke-width="1"/></pattern>`,
    );
    textureSvg = `<rect width="${W}" height="${H}" fill="url(#fx-tex)"/>`;
  }
  if (defs) defsParts.push(defs);
  const css = baseCss(t) + motionCss() + (style || '') + reducedMotionCss;
  const border = frame
    ? `<rect x=".5" y=".5" width="${r2(W - 1)}" height="${r2(H - 1)}" rx="${R}" fill="none" stroke="${t.border}"/>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc" font-family="${esc(fontStack)}">` +
    `<title id="title">${esc(title)}</title>` +
    `<desc id="desc">${esc(desc)}</desc>` +
    `<style>${css}</style>` +
    `<defs>${defsParts.join('')}</defs>` +
    `<g clip-path="url(#fx-frame)">` +
    `<rect width="${W}" height="${H}" fill="${t[bg] ?? bg}"/>` +
    textureSvg +
    body +
    `</g>` +
    border +
    `</svg>\n`
  );
}

/** Convenience: run a per-mode builder for both modes. build(mode, theme) -> svg string. */
export function bothModes(name, build) {
  return ['dark', 'light'].map((mode) => ({ file: `${name}-${mode}.svg`, svg: build(mode, themes[mode]) }));
}

/* ------------------------------------------------------------------ */
/* safety                                                              */
/* ------------------------------------------------------------------ */

/**
 * Lint an SVG string for things GitHub's <img>/camo pipeline strips or that break the
 * rules (JS, external refs, foreignObject, web fonts). Returns an array of problems.
 */
export function lintSvg(svg) {
  const problems = [];
  const checks = [
    [/<script\b/i, '<script> is not allowed'],
    [/<foreignObject\b/i, '<foreignObject> is not allowed'],
    [/\son[a-z]+\s*=/i, 'event handler attribute (on*) is not allowed'],
    [/(?:xlink:)?href\s*=\s*["'](?!#)/i, 'external href (only #fragment refs allowed)'],
    [/url\(\s*['"]?(?!#)/i, 'url() must reference a local #id'],
    [/@import\b/i, '@import is not allowed'],
    [/@font-face\b/i, '@font-face / web fonts are not allowed'],
    [/<image\b/i, '<image> embeds are not allowed'],
    [/javascript:/i, 'javascript: URLs are not allowed'],
  ];
  for (const [re, msg] of checks) if (re.test(svg)) problems.push(msg);
  if (!/^<svg[^>]*\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg)) problems.push('root must be <svg xmlns=...>');
  if (!/role="img"/.test(svg) || !/<title\b/.test(svg)) problems.push('missing role="img" or <title>');
  if (!/prefers-reduced-motion/.test(svg)) problems.push('missing prefers-reduced-motion block');
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  if (dup.length) problems.push(`duplicate ids: ${[...new Set(dup)].join(', ')}`);
  return problems;
}
export { compact } from './theme.mjs';
