// Section 6 · Activity
// Stat tiles (totals), a terminal-style contribution heatmap (weeks as columns, Mon..Sun rows)
// and a SHIPPING LOG gantt (first -> last commit per project code, Jul 2026 -> today).
// Data: ctx.stats (codes only). Output: activity-dark.svg / activity-light.svg.

const NAME = 'activity';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAY = 86400000;

/* ---------------- local helpers (date math, all UTC) ---------------- */

const toMs = (iso) => Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);
/** "2026-10-07" -> "07 OCT" */
const shortDate = (iso) => {
  const d = new Date(toMs(iso));
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]}`;
};
/** Monday-based weekday 0..6 */
const weekday = (iso) => (new Date(toMs(iso)).getUTCDay() + 6) % 7;

/** Quantile of a sorted numeric array. */
function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Heat thresholds from the distribution of non-zero days (like GitHub's quartiles). */
function heatThresholds(counts) {
  const nz = counts.filter((n) => n > 0).sort((a, b) => a - b);
  if (nz.length < 4) return null; // fall back to linear max scaling
  const t = [1, Math.ceil(quantile(nz, 0.35)), Math.ceil(quantile(nz, 0.65)), Math.ceil(quantile(nz, 0.88))];
  for (let i = 1; i < 4; i++) if (t[i] <= t[i - 1]) t[i] = t[i - 1] + 1;
  return t;
}

/** Longest run of consecutive active days: {len, start, end}. */
function longestRun(calendar) {
  let best = { len: 0, start: null, end: null };
  let len = 0;
  let start = null;
  for (const d of calendar) {
    if (d.count > 0) {
      if (len === 0) start = d.date;
      len += 1;
      if (len > best.len) best = { len, start, end: d.date };
    } else len = 0;
  }
  return best;
}

export default function render(ctx) {
  const { lib, themes, stats, content } = ctx;
  const { svgDoc, panelHeader, panel, rect, text, hline, vline, sparkline, anim, glow, esc, r2, fmtNumber, fmtPct, textWidthMax, heatLevel, dot, baseline, compact } = lib;

  /* ---------------- data prep (mode independent) ---------------- */
  const calendar = [...(stats.calendar ?? [])].sort((a, b) => toMs(a.date) - toMs(b.date));
  const today = calendar.length ? calendar[calendar.length - 1].date : String(stats.generatedAt).slice(0, 10);
  const totals = stats.totals ?? {};
  const order = (content.projects ?? []).map((p) => p.code);
  const meta = Object.fromEntries((content.projects ?? []).map((p) => [p.code, p]));
  const projects = order
    .filter((code) => stats.projects?.[code]?.firstCommit)
    .map((code) => ({ code, ...stats.projects[code], public: !!meta[code]?.public }))
    // a shipping log reads chronologically: earliest first commit on top
    .sort((a, b) => toMs(a.firstCommit) - toMs(b.firstCommit) || order.indexOf(a.code) - order.indexOf(b.code));

  // weeks: columns from two weeks before the first project commit (the lone sign-up day would
  // otherwise leave months of empty columns), capped at MAX_WEEKS so cells stay large as the
  // history grows (older weeks scroll off)
  const MAX_WEEKS = 26;
  const firstWork = order.map((c) => stats.projects?.[c]?.firstCommit).filter(Boolean).sort()[0];
  const anchor = firstWork ?? calendar[0]?.date ?? today;
  const joinMon = Math.max(
    calendar.length ? toMs(calendar[0].date) - weekday(calendar[0].date) * DAY : toMs(today),
    toMs(anchor) - weekday(anchor) * DAY - 14 * DAY,
  );
  const allWeeks = Math.max(1, Math.floor((toMs(today) - joinMon) / DAY / 7) + 1);
  const nWeeks = Math.min(MAX_WEEKS, allWeeks);
  const firstMon = joinMon + (allWeeks - nWeeks) * 7 * DAY;
  const byDate = new Map(calendar.map((d) => [d.date, Number(d.count) || 0]));
  const heatFrom = toIso(Math.max(firstMon, calendar.length ? toMs(calendar[0].date) : firstMon));
  const weeks = [];
  for (let w = 0; w < nWeeks; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const iso = toIso(firstMon + (w * 7 + d) * DAY);
      if (toMs(iso) > toMs(today) || !byDate.has(iso)) days.push(null);
      else days.push({ date: iso, count: byDate.get(iso) });
    }
    weeks.push(days);
  }
  const weeklyTotals = weeks.map((ds) => ds.reduce((s, d) => s + (d ? d.count : 0), 0));
  const counts = calendar.map((d) => Number(d.count) || 0);
  const th = heatThresholds(counts);
  const maxCount = Math.max(1, ...counts);
  const level = (c) => heatLevel(c, th ?? maxCount);
  const run = longestRun(calendar);
  const lastCount = byDate.get(today) ?? 0;

  // weekly commit segments per project: weekly[] = 16 most recent ISO weeks, oldest first,
  // the last one being the week that contains `today`.
  const todayMon = toMs(today) - weekday(today) * DAY;
  const weeklyAll = projects.flatMap((p) => p.weekly ?? []).map((n) => Number(n) || 0);
  const wth = heatThresholds(weeklyAll);
  const wmax = Math.max(1, ...weeklyAll);
  const wlevel = (c) => heatLevel(c, wth ?? wmax);
  const segmentsOf = (p) => {
    const wk = p.weekly ?? [];
    const lo = toMs(p.firstCommit);
    const hi = toMs(p.lastCommit) + DAY;
    const out = [];
    wk.forEach((n, k) => {
      if (!(n > 0)) return;
      const ws = todayMon - (wk.length - 1 - k) * 7 * DAY;
      const a = Math.max(ws, lo);
      const b = Math.min(ws + 7 * DAY, hi);
      if (b > a) out.push({ a, b, n: Number(n), lv: wlevel(Number(n)) });
    });
    return out;
  };

  /* ---------------- render one mode ---------------- */
  const build = (mode) => {
    const t = themes[mode];
    const W = t.width;
    const P = t.pad;
    const hs = t.heatStroke ? { stroke: 'amberDim', strokeWidth: 0.5, extra: { 'stroke-opacity': 0.5 } } : {};
    const inner = W - 2 * P;
    const fs = t.fontSizes;
    const ls = t.letterSpacing.caps;
    const ease = t.motion.ease;
    const parts = [];
    let y = 14;

    const hdr = panelHeader({ x: P, y, w: inner, fkey: '6', label: 'Activity', right: stats.syncLabel ? `SYNC ${stats.syncLabel}` : undefined, mode });
    parts.push(hdr.svg);
    y += hdr.height + t.spacing.md;

    /* ===== (b) stat tiles ===== */
    const tileGap = 8;
    const tileH = 68;
    const vizW = 44;
    const tiles = [
      {
        label: 'Contributions',
        value: fmtNumber(totals.contributions),
        sub: `since ${shortDate(stats.joined ?? calendar[0]?.date ?? today)}`,
        accent: true,
        viz: (x, yy) => sparkline(weeklyTotals, { x, y: yy - 2, w: vizW, h: 22, mode, color: 'amber' }),
      },
      {
        label: 'Commits',
        value: fmtNumber(totals.commits),
        sub: `${totals.projects ?? projects.length} projects`,
      },
      {
        label: 'Active days',
        value: fmtNumber(totals.activeDays),
        sub: `${fmtPct(calendar.length ? (totals.activeDays ?? 0) / calendar.length : 0)} of ${fmtNumber(calendar.length)} days`,
        meter: calendar.length ? (totals.activeDays ?? 0) / calendar.length : 0,
      },
      {
        label: 'Longest streak',
        value: fmtNumber(totals.longestStreak),
        unit: totals.longestStreak === 1 ? 'day' : 'days',
        sub: run.len === totals.longestStreak && run.start ? `${shortDate(run.start)}–${shortDate(run.end)}` : 'in a row',
      },
      {
        label: 'Current streak',
        value: fmtNumber(totals.currentStreak),
        unit: totals.currentStreak === 1 ? 'day' : 'days',
        sub: totals.currentStreak > 0 ? (lastCount > 0 ? 'through today' : 'through yesterday') : 'resting',
        live: totals.currentStreak > 0,
      },
      {
        label: 'Private share',
        value: fmtPct(totals.privateShare),
        sub: `${fmtPct(1 - (totals.privateShare ?? 0))} public`,
        meter: totals.privateShare ?? 0,
      },
    ];
    const pitch = (inner + tileGap) / tiles.length;
    tiles.forEach((tl, i) => {
      const x = Math.round(P + i * pitch);
      const w = Math.round(P + (i + 1) * pitch - tileGap) - x;
      const g = [];
      g.push(panel({ x, y, w, h: tileH, mode }));
      // short amber tick on the top-left edge: terminal "field" marker
      g.push(rect({ x: x + 1, y: y + 1, w: 2, h: 14, fill: tl.accent ? 'amber' : 'borderStrong', mode }));
      g.push(text({ x: x + 10, y: y + 17, text: tl.label.toUpperCase(), size: 'xs', fill: 'textFaint', weight: 700, letterSpacing: ls, maxWidth: w - 20, mode }));
      const valY = y + 46;
      const valW = textWidthMax(tl.value, fs.hero);
      const unit = tl.unit ? `<tspan font-size="${fs.sm}" font-weight="400" fill="${t.textDim}" dx="5">${esc(tl.unit)}</tspan>` : '';
      g.push(
        `<text x="${x + 10}" y="${valY}" font-size="${fs.hero}" font-weight="700" fill="${tl.accent ? t.amber : t.text}"${tl.accent ? glow(mode) : ''}>${esc(tl.value)}${unit}</text>`,
      );
      g.push(text({ x: x + 10, y: y + 60, text: tl.sub, size: 'xs', fill: 'textDim', maxWidth: w - 20, mode }));
      const fullW = valW + (tl.unit ? 5 + textWidthMax(tl.unit, fs.sm) : 0);
      const vizX = x + w - 10 - vizW;
      const room = x + 10 + fullW + 8 <= vizX;
      if (tl.viz && room) g.push(tl.viz(vizX, y + 25));
      if (tl.meter != null && room) {
        const f = Math.max(0, Math.min(1, tl.meter));
        g.push(rect({ x: vizX, y: y + 36, w: vizW, h: 4, r: 1, fill: 'panelAlt', mode }));
        g.push(rect({ x: vizX, y: y + 36, w: Math.max(1, r2(vizW * f)), h: 4, r: 1, fill: 'amberDim', mode, cls: 'fx-growx', style: anim({ delay: 0.5 + i * 0.08, dur: 0.9 }) }));
      }
      if (tl.live) {
        g.push(dot({ x: x + w - 14, y: y + 13, r: 3, fill: 'green', mode, pulse: true }));
      }
      parts.push(`<g class="fx-rise" style="${anim({ delay: 0.1 + i * t.motion.stagger })}">${g.join('')}</g>`);
    });
    y += tileH + 14;

    /* ===== lower band: heatmap (left) + shipping log (right) ===== */
    const bandGap = 12;
    const dayLabW = 30;
    // cell pitch from a ~452px target panel, then the panel hugs the grid exactly
    const cp = Math.min(20, Math.floor((452 - 24 - dayLabW + 3) / weeks.length));
    const cs = cp - 3; // cell size
    const gridW = weeks.length * cp - 3;
    const heatW = 24 + dayLabW + gridW;
    const ganttX = P + heatW + bandGap;
    const ganttW = W - P - ganttX;
    const bandH = Math.max(194, 47 + 7 * cp - 3 + 32); // grid + legend row
    const titleY = y + 19; // sub-panel title baseline
    const axisY = y + 40; // month label baseline
    const gridTop = y + 47;
    const footY = y + bandH - 11; // legend baseline

    const subTitle = (x, w, label, right) =>
      text({ x: x + 12, y: titleY, text: label.toUpperCase(), size: 'xs', fill: 'amber', weight: 700, letterSpacing: ls, mode }) +
      (right ? text({ x: x + w - 12, y: titleY, text: right, size: 'xs', fill: 'textFaint', anchor: 'end', letterSpacing: 0.3, mode }) : '') +
      hline({ x: x + 12, y: y + 27, w: w - 24, stroke: 'border', mode });

    /* ----- (a) heatmap ----- */
    parts.push(panel({ x: P, y, w: heatW, h: bandH, mode }));
    parts.push(subTitle(P, heatW, 'Contribution heatmap', `${weeks.length} WKS · ${shortDate(heatFrom)} → ${shortDate(today)}`));
    const gx = P + 12 + dayLabW;
    ['MON', '', 'WED', '', 'FRI', '', ''].forEach((lab, d) => {
      if (lab) parts.push(text({ x: P + 12, y: r2(gridTop + d * cp + cs / 2 + fs.xs * 0.35), text: lab, size: 'xs', fill: 'textFaint', mode }));
    });
    // month labels where a month starts inside a column (first column always labelled)
    let lastLabelX = -Infinity;
    weeks.forEach((ds, w) => {
      const mon = toMs(toIso(firstMon + w * 7 * DAY));
      let label = null;
      for (let d = 0; d < 7; d++) {
        const dt = new Date(mon + d * DAY);
        if (dt.getUTCDate() === 1 || (w === 0 && d === 0)) label = MONTHS[dt.getUTCMonth()];
      }
      if (w === 0) label = MONTHS[new Date(Math.max(mon, toMs(heatFrom))).getUTCMonth()];
      const lx = gx + w * cp;
      if (label && lx - lastLabelX >= 30) {
        parts.push(text({ x: lx, y: axisY, text: label, size: 'xs', fill: 'textFaint', mode }));
        lastLabelX = lx;
      }
    });
    // cells, revealed column by column
    weeks.forEach((ds, w) => {
      const cells = [];
      ds.forEach((d, row) => {
        if (!d) return;
        const lv = level(d.count);
        const cx = gx + w * cp;
        const cy = gridTop + row * cp;
        cells.push(rect({ x: cx, y: cy, w: cs, h: cs, r: 2, fill: t.heat[lv], mode, ...(lv > 0 ? hs : {}) }));
      });
      parts.push(`<g class="fx-fade" style="${anim({ delay: 0.35 + w * 0.025, dur: 0.35 })}">${cells.join('')}</g>`);
    });
    // today outline
    {
      const w = weeks.length - 1;
      const row = weekday(today);
      parts.push(
        `<g class="fx-fade" style="${anim({ delay: 0.35 + weeks.length * 0.025 + 0.2 })}">` +
          rect({ x: gx + w * cp - 1.5, y: gridTop + row * cp - 1.5, w: cs + 3, h: cs + 3, r: 3, stroke: 'amber', strokeWidth: 1, fill: 'none', mode, cls: 'fx-pulse' }) +
          `</g>`,
      );
    }
    // legend: left note, right scale
    parts.push(text({ x: P + 12, y: footY, text: '◆', size: 'xs', fill: 'amber', mode }));
    parts.push(text({ x: P + 12 + 13, y: footY, text: 'private work included', size: 'xs', fill: 'textDim', mode }));
    {
      const sq = 10;
      const sg = 3;
      const right = P + heatW - 12;
      const moreW = textWidthMax('more', 'xs');
      const scaleW = 5 * sq + 4 * sg;
      const sx = right - moreW - 6 - scaleW;
      parts.push(text({ x: right, y: footY, text: 'more', size: 'xs', fill: 'textFaint', anchor: 'end', mode }));
      parts.push(text({ x: sx - 6, y: footY, text: 'less', size: 'xs', fill: 'textFaint', anchor: 'end', mode }));
      for (let i = 0; i < 5; i++) parts.push(rect({ x: sx + i * (sq + sg), y: footY - 8.5, w: sq, h: sq, r: 2, fill: t.heat[i], mode, ...(i > 0 ? hs : {}) }));
    }

    /* ----- (c) shipping log gantt ----- */
    parts.push(panel({ x: ganttX, y, w: ganttW, h: bandH, mode }));
    parts.push(subTitle(ganttX, ganttW, 'Shipping log', 'FIRST → LAST COMMIT'));
    const codeW = 48;
    const cntW = 34;
    const tx0 = ganttX + 12 + codeW;
    const tx1 = ganttX + ganttW - 12 - cntW;
    // axis from the 1st of the month of the earliest first commit (not the sign-up month)
    const startMs = toMs(projects[0]?.firstCommit ?? stats.joined ?? calendar[0]?.date ?? today);
    const d0 = Date.UTC(new Date(startMs).getUTCFullYear(), new Date(startMs).getUTCMonth(), 1);
    const d1 = toMs(today) + 2 * DAY; // small runway past today
    const xAt = (ms) => r2(tx0 + ((ms - d0) / (d1 - d0)) * (tx1 - tx0));
    const rowsTop = gridTop;
    const rowsBottom = footY - 16;
    const rowH = Math.min(22, (rowsBottom - rowsTop) / Math.max(1, projects.length));
    const todayX = xAt(toMs(today) + DAY / 2);
    const todayLabW = textWidthMax('TODAY', 'xs');
    const rowsEnd = rowsTop + rowH * projects.length;
    // zebra rows (terminal table feel), under everything else
    projects.forEach((p, i) => {
      if (i % 2 === 1) parts.push(rect({ x: ganttX + 1, y: r2(rowsTop + i * rowH), w: ganttW - 2, h: rowH, fill: 'panelAlt', mode }));
    });
    // month gridlines + labels (a label never runs into the TODAY tag)
    for (let m = new Date(d0); m.getTime() <= d1; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
      const mx = xAt(m.getTime());
      if (mx > tx0 + 1) parts.push(vline({ x: mx, y: axisY + 5, h: rowsEnd - axisY - 5, stroke: 'border', dash: '2 3', mode }));
      if (mx + 3 + textWidthMax('MMM', 'xs') < todayX - 3) parts.push(text({ x: mx + 3, y: axisY, text: MONTHS[m.getUTCMonth()], size: 'xs', fill: 'textFaint', mode }));
    }
    parts.push(text({ x: ganttX + ganttW - 12, y: axisY, text: 'CMTS', size: 'xs', fill: 'textFaint', anchor: 'end', mode }));
    // rows
    projects.forEach((p, i) => {
      const ry = rowsTop + i * rowH;
      const cy = r2(ry + rowH / 2);
      const by = r2(cy + fs.sm * 0.35);
      const delay = 0.8 + i * 0.1;
      parts.push(text({ x: ganttX + 12, y: by, text: p.code, size: 'sm', fill: p.public ? 'cyan' : 'amber', weight: 700, mode }));
      const bx = xAt(toMs(p.firstCommit));
      // bars never touch the TODAY rule
      const bx2 = Math.min(todayX - 3, Math.max(bx + 4, xAt(toMs(p.lastCommit) + DAY)));
      const bh = 10;
      const g = [];
      // thin span line first -> last commit, then weekly heat blocks on top
      g.push(rect({ x: bx, y: r2(cy - 1), w: r2(bx2 - bx), h: 2, fill: 'borderStrong', mode }));
      const segs = segmentsOf(p);
      if (p.public || !segs.length) g.push(rect({ x: bx, y: r2(cy - bh / 2), w: r2(bx2 - bx), h: bh, r: 1, fill: p.public ? 'cyan' : 'amberDim', mode }));
      else
        for (const s of segs) {
          const sx = xAt(s.a);
          const sw = Math.max(2, r2(Math.min(xAt(s.b) - 1, bx2) - sx));
          g.push(rect({ x: sx, y: r2(cy - bh / 2), w: sw, h: bh, r: 1, fill: t.heat[s.lv], mode, ...hs }));
        }
      // start cap at the first commit
      g.push(rect({ x: bx - 1, y: r2(cy - bh / 2 - 2), w: 2, h: bh + 4, fill: p.public ? 'cyan' : 'amber', mode }));
      parts.push(`<g class="fx-growx" style="${anim({ delay, dur: 0.7 })}">${g.join('')}</g>`);
      const lab = shortDate(p.firstCommit);
      const labW = textWidthMax(lab, 'xs');
      const ly = r2(cy + fs.xs * 0.35);
      const fade = anim({ delay: delay + 0.35 });
      // label on a knock-out plate in the row colour, so the month gridlines never cut through it
      const plate = i % 2 === 1 ? 'panelAlt' : 'panel';
      const lx = bx - 6 - labW >= tx0 ? bx - 6 - labW : bx2 + 6;
      parts.push(
        `<g class="fx-fade" style="${fade}">` +
          rect({ x: r2(lx - 3), y: r2(cy - 7), w: r2(labW + 6), h: 14, fill: plate, mode }) +
          text({ x: lx, y: ly, text: lab, size: 'xs', fill: 'textDim', mode }) +
          `</g>`,
      );
      parts.push(text({ x: ganttX + ganttW - 12, y: by, text: fmtNumber(p.commits), size: 'sm', fill: 'text', anchor: 'end', mode }));
    });
    // TODAY marker: amber hairline from the axis to a solid key chip in the footer row
    const chipW = Math.ceil(todayLabW + 10);
    const chipX = r2(Math.min(todayX - chipW / 2, ganttX + ganttW - 12 - chipW));
    const chipY = footY - 9.5;
    parts.push(
      `<g class="fx-fade" style="${anim({ delay: 0.6 })}">` +
        vline({ x: todayX, y: axisY - 8, h: chipY - axisY + 8, stroke: "amber", mode }) +
        rect({ x: chipX, y: chipY, w: chipW, h: 13, r: t.radius.key, fill: "amber", mode }) +
        text({ x: r2(chipX + chipW / 2), y: r2(chipY + 9.6), text: "TODAY", size: "xs", fill: "onAmber", weight: 700, anchor: "middle", mode }) +
        `</g>`,
    );
    // footer legend: weekly heat scale + public marker (kept clear of the TODAY chip)
    {
      let lx = ganttX + 12;
      const out = [];
      for (let i = 1; i < 5; i++) out.push(rect({ x: lx + (i - 1) * 11, y: footY - 8.5, w: 8, h: 10, r: 1, fill: t.heat[i], mode }));
      lx += 4 * 11 + 4;
      const l1 = "commits/wk";
      out.push(text({ x: lx, y: footY, text: l1, size: "xs", fill: "textDim", mode }));
      lx += textWidthMax(l1, "xs") + 14;
      const l2 = "public repo";
      if (lx + 13 + textWidthMax(l2, "xs") + 8 <= chipX) {
        out.push(rect({ x: lx, y: footY - 8.5, w: 8, h: 10, r: 1, fill: "cyan", mode }));
        out.push(text({ x: lx + 13, y: footY, text: l2, size: "xs", fill: "textDim", mode }));
      }
      parts.push(out.join(""));
    }

    y += bandH + 16;

    const desc =
      `Activity since ${shortDate(stats.joined ?? today)} ${String(stats.joined ?? today).slice(0, 4)}, private work included: ` +
      `${fmtNumber(totals.contributions)} contributions, ${fmtNumber(totals.commits)} commits across ${totals.projects ?? projects.length} projects, ` +
      `${fmtNumber(totals.activeDays)} active days, longest streak ${totals.longestStreak} days, current streak ${totals.currentStreak} days, ` +
      `${fmtPct(totals.privateShare)} in private repos. Shipping log: ` +
      projects.map((p) => `${p.code} ${shortDate(p.firstCommit)} to ${shortDate(p.lastCommit)}`).join(', ') +
      '.';

    return svgDoc({
      width: W,
      height: Math.round(y),
      mode,
      title: 'Activity: contribution heatmap, totals and shipping log',
      desc,
      body: parts.join(''),
    });
  };

  /* ---------------- compact (phone) variant: 420 wide, >= 13px ---------------- */
  const buildCompact = (mode) => {
    const t = themes[mode];
    const fs = compact.fontSizes;
    const W = compact.width;
    const P = compact.pad;
    const inner = W - 2 * P;
    const ls = t.letterSpacing.caps;
    const hs = t.heatStroke ? { stroke: 'amberDim', strokeWidth: 0.5, extra: { 'stroke-opacity': 0.5 } } : {};
    const parts = [];
    let y = 10;
    const hdr = panelHeader({ x: P, y, w: inner, fkey: '6', label: 'Activity', right: `SINCE ${shortDate(stats.joined ?? calendar[0]?.date ?? today)}`, size: fs.sm, metaSize: fs.xs, h: compact.headerHeight, mode });
    parts.push(hdr.svg);
    y += hdr.height + 12;

    // KPI tiles, 2 x 3
    const kpis = [
      { label: 'Contributions', value: fmtNumber(totals.contributions), sub: 'private work incl.', accent: true },
      { label: 'Commits', value: fmtNumber(totals.commits), sub: `${totals.projects ?? projects.length} projects` },
      { label: 'Active days', value: fmtNumber(totals.activeDays), sub: `of ${fmtNumber(calendar.length)} days` },
      { label: 'Longest streak', value: fmtNumber(totals.longestStreak), sub: 'days in a row' },
      { label: 'Current streak', value: fmtNumber(totals.currentStreak), sub: totals.currentStreak > 0 ? (lastCount > 0 ? 'through today' : 'through yesterday') : 'resting', live: totals.currentStreak > 0 },
      { label: 'Private share', value: fmtPct(totals.privateShare), sub: `${fmtPct(1 - (totals.privateShare ?? 0))} public` },
    ];
    const gap = 8;
    const tw = (inner - gap) / 2;
    const th = 74;
    kpis.forEach((k, i) => {
      const x = r2(P + (i % 2) * (tw + gap));
      const ty = y + Math.floor(i / 2) * (th + gap);
      const g = [panel({ x, y: ty, w: tw, h: th, mode }), rect({ x: x + 1, y: ty + 1, w: 2, h: 16, fill: k.accent ? 'amber' : 'borderStrong', mode })];
      g.push(text({ x: x + 12, y: ty + 20, text: k.label.toUpperCase(), size: fs.xs, weight: 700, fill: 'textFaint', letterSpacing: 0.4, maxWidth: tw - 24, mode }));
      g.push(`<text x="${x + 12}" y="${ty + 46}" font-size="${fs.hero}" font-weight="700" fill="${k.accent ? t.amber : t.text}"${k.accent ? glow(mode) : ''}>${esc(k.value)}</text>`);
      g.push(text({ x: x + 12, y: ty + 64, text: k.sub, size: fs.xs, fill: 'textDim', maxWidth: tw - 24, mode }));
      if (k.live) g.push(dot({ x: x + tw - 14, y: ty + 15, r: 3.5, fill: 'green', mode, pulse: true }));
      parts.push(`<g class="fx-rise" style="${anim({ delay: 0.1 + i * t.motion.stagger })}">${g.join('')}</g>`);
    });
    y += 3 * th + 2 * gap + 12;

    // heatmap: last 12 weeks
    const NW = 12;
    const wk = weeks.slice(-NW);
    const wkStart = firstMon + (weeks.length - wk.length) * 7 * DAY;
    const dayLabW = 36;
    const cp = Math.min(26, Math.floor((inner - 24 - dayLabW + 4) / wk.length));
    const cs = cp - 4;
    const hTop = y;
    const titleH = 30;
    const gridTop = hTop + titleH + 26;
    const hH = titleH + 26 + 7 * cp + 30;
    parts.push(panel({ x: P, y: hTop, w: inner, h: hH, mode }));
    parts.push(text({ x: P + 12, y: baseline(hTop, titleH, fs.xs), text: 'CONTRIBUTIONS · 12 WKS', size: fs.xs, weight: 700, fill: 'amber', letterSpacing: ls, mode }));
    parts.push(hline({ x: P + 12, y: hTop + titleH, w: inner - 24, stroke: 'border', mode }));
    const gx = P + 12 + dayLabW;
    ['MON', '', 'WED', '', 'FRI', '', ''].forEach((lab, d) => {
      if (lab) parts.push(text({ x: P + 12, y: r2(gridTop + d * cp + cs / 2 + fs.xs * 0.35), text: lab, size: fs.xs, fill: 'textFaint', mode }));
    });
    let lastLabelX = -Infinity;
    wk.forEach((ds, w) => {
      const mon = wkStart + w * 7 * DAY;
      let label = w === 0 ? MONTHS[new Date(mon).getUTCMonth()] : null;
      for (let d = 0; d < 7; d++) if (new Date(mon + d * DAY).getUTCDate() === 1) label = MONTHS[new Date(mon + d * DAY).getUTCMonth()];
      const lx = gx + w * cp;
      if (label && lx - lastLabelX >= 40) {
        parts.push(text({ x: lx, y: gridTop - 9, text: label, size: fs.xs, fill: 'textFaint', mode }));
        lastLabelX = lx;
      }
      const cellsSvg = ds
        .map((d, row) => (d ? rect({ x: gx + w * cp, y: gridTop + row * cp, w: cs, h: cs, r: 3, fill: t.heat[level(d.count)], mode, ...(level(d.count) > 0 ? hs : {}) }) : ''))
        .join('');
      parts.push(`<g class="fx-fade" style="${anim({ delay: 0.4 + w * 0.03, dur: 0.35 })}">${cellsSvg}</g>`);
    });
    {
      const row = weekday(today);
      parts.push(rect({ x: gx + (wk.length - 1) * cp - 1.5, y: gridTop + row * cp - 1.5, w: cs + 3, h: cs + 3, r: 4, stroke: 'amber', fill: 'none', mode, cls: 'fx-pulse' }));
    }
    const legY = hTop + hH - 11;
    parts.push(text({ x: P + 12, y: legY, text: 'private work included', size: fs.xs, fill: 'textDim', mode }));
    for (let i = 0; i < 5; i++) parts.push(rect({ x: P + inner - 12 - (5 - i) * 15 + 3, y: legY - 10, w: 12, h: 12, r: 2, fill: t.heat[i], mode, ...(i > 0 ? hs : {}) }));
    y += hH + 12;

    // shipping log as a list
    const sTop = y;
    const rowH = 28;
    const sH = titleH + 6 + projects.length * rowH + 6;
    parts.push(panel({ x: P, y: sTop, w: inner, h: sH, mode }));
    parts.push(text({ x: P + 12, y: baseline(sTop, titleH, fs.xs), text: 'SHIPPING LOG', size: fs.xs, weight: 700, fill: 'amber', letterSpacing: ls, mode }));
    parts.push(text({ x: P + inner - 12, y: baseline(sTop, titleH, fs.xs), text: 'FIRST → LAST · CMTS', size: fs.xs, fill: 'textFaint', anchor: 'end', mode }));
    parts.push(hline({ x: P + 12, y: sTop + titleH, w: inner - 24, stroke: 'border', mode }));
    projects.forEach((p, i) => {
      const ry = sTop + titleH + 6 + i * rowH;
      if (i % 2 === 1) parts.push(rect({ x: P + 1, y: ry, w: inner - 2, h: rowH, fill: 'panelAlt', mode }));
      const by = baseline(ry, rowH, fs.md);
      parts.push(
        `<g class="fx-fade" style="${anim({ delay: 0.9 + i * 0.08 })}">` +
          text({ x: P + 12, y: by, text: p.code, size: fs.md, weight: 700, fill: p.public ? 'cyan' : 'amber', mode }) +
          text({ x: P + 92, y: by, text: `${shortDate(p.firstCommit)} → ${shortDate(p.lastCommit)}`, size: fs.sm, fill: 'textDim', mode }) +
          text({ x: P + inner - 12, y: by, text: fmtNumber(p.commits), size: fs.md, weight: 700, fill: 'text', anchor: 'end', mode }) +
          `</g>`,
      );
    });
    y += sH + 14;
    return svgDoc({ width: W, height: Math.round(y), mode, title: 'Activity: contribution heatmap, totals and shipping log', desc: descOf(), body: parts.join('') });
  };

  const descOf = () =>
    `Activity since ${shortDate(stats.joined ?? today)} ${String(stats.joined ?? today).slice(0, 4)}, private work included: ` +
    `${fmtNumber(totals.contributions)} contributions, ${fmtNumber(totals.commits)} commits across ${totals.projects ?? projects.length} projects, ` +
    `${fmtNumber(totals.activeDays)} active days, longest streak ${totals.longestStreak} days, current streak ${totals.currentStreak} days, ` +
    `${fmtPct(totals.privateShare)} in private repos. Shipping log: ` +
    projects.map((p) => `${p.code} ${shortDate(p.firstCommit)} to ${shortDate(p.lastCommit)}`).join(', ') +
    '.';

  return [
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-${mode}.svg`, svg: build(mode) })),
    ...['dark', 'light'].map((mode) => ({ file: `${NAME}-compact-${mode}.svg`, svg: buildCompact(mode) })),
  ];
}
