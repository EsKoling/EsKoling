// Section 1: the animated hero. A Bloomberg-style terminal window:
//   top bar (ESKO <GO>, user tag, sync stamp) + passive function-key legend of the page sections
//   console: "> whoami" -> headline, then a looping agent session: three sessions take turns
//            ("> ship OPS --milestone M19", HRIS, TRADE), each ticking plan/build/review/commit
//            to ✓ and flashing its row in the watchlist when the commit lands
//   PROFILE quote panel: key figures (COMMITS ticks every few seconds) + weekly contribution bars
//   WATCHLIST: one row per project code with status, commits, last-4-week count and sparkline
//   ticker tape of every stack item, looping forever.
// Intro order: whoami -> headline (by ~1.5s) -> profile -> first session -> watchlist rows.
// Static CSS is the final frame (first session shipped); keyframes only describe motion, so
// reduced motion and the camo still show the finished picture.
//
// Outputs: hero-{dark,light}.svg (840 wide) and hero-compact-{dark,light}.svg (420 wide, >= 13px
// type, for phones: no profile panel, a narrower watchlist).

const NAME = 'hero';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// agent sessions shown in turn (code, milestone); codes missing from content are skipped
const SESSIONS = [
  ['OPS', 'M19'],
  ['HRIS', 'M6'],
  ['TRADE', 'M7'],
];
const STAGES = [
  { label: 'plan', dur: 0.5 },
  { label: 'build', dur: 0.85 },
  { label: 'review(security, code)', dur: 0.95 },
  { label: 'commit', dur: 0.4 },
];

const sum = (a) => a.reduce((s, n) => s + (Number(n) || 0), 0);
const DAY = 86400000;
const toMs = (iso) => Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);

export default function render(ctx) {
  const { stats, content, themes, lib } = ctx;
  const { svgDoc, text, rect, hline, vline, panel, typeText, sparkPath, anim, esc, r2, fmtNumber, fmtPct, fitText, wrapText, textWidthMax, textWidth, baseline, glow, compact } = lib;

  /* ---------------- data (mode independent) ---------------- */
  const projects = (content.projects ?? []).map((p) => {
    const s = stats.projects?.[p.code] ?? {};
    const weekly = Array.from({ length: 16 }, (_, i) => Number((s.weekly ?? [])[(s.weekly ?? []).length - 16 + i]) || 0);
    let status;
    if (p.public) status = { label: 'PUBLIC', fill: 'cyan', spark: 'cyan' };
    else if (/production/i.test(p.status ?? '')) status = { label: 'LIVE', fill: 'green', spark: 'green' };
    else if (/v\d/i.test(p.status ?? '')) status = { label: (p.status.match(/v\d+/i)[0] || 'V1').toUpperCase(), fill: 'textDim', spark: 'amberDim' };
    else status = { label: 'BUILD', fill: 'amber', spark: 'amber' };
    return { code: p.code, line: p.oneLiner ?? p.title ?? '', commits: Number(s.commits) || 0, weekly, last4: sum(weekly.slice(-4)), status };
  });
  const codes = new Set(projects.map((p) => p.code));
  const sessions = SESSIONS.filter(([c]) => codes.has(c));
  if (!sessions.length && projects[0]) sessions.push([projects[0].code, 'M1']);

  const [headTitle, ...headRest] = String(content.headline ?? '').split(' · ');
  const sentences = (headRest.join(' · ').match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean);
  const pctMatch = (content.about ?? []).join(' ').match(/(\d{1,3})%\s+of my code/i);
  const agentPct = pctMatch ? `~${pctMatch[1]}%` : '~95%';
  const inProd = (content.projects ?? []).filter((p) => /production/i.test(p.status ?? '')).length;
  const tot = stats.totals ?? {};
  const cal = stats.calendar ?? [];
  // weekly contributions, trimmed to the week before the first project commit (the sign-up day
  // alone would otherwise leave months of empty bars)
  const firstWork = Object.values(stats.projects ?? {})
    .map((p) => p.firstCommit)
    .filter(Boolean)
    .sort()[0];
  const weeklyContrib = [];
  for (let i = 0; i < cal.length; i += 7) weeklyContrib.push({ start: cal[i].date, n: sum(cal.slice(i, i + 7).map((d) => d.count)) });
  let wStart = 0;
  if (firstWork) {
    const idx = weeklyContrib.findIndex((w) => toMs(w.start) + 7 * DAY > toMs(firstWork));
    if (idx > 0) wStart = idx - 1;
  }
  const contribWeeks = weeklyContrib.slice(wStart).map((w) => w.n);

  const groups = [{ label: 'AGENTS', items: content.stacks?.agent ?? [] }];
  for (const [k, v] of Object.entries(content.stacks?.ship ?? {})) groups.push({ label: k.toUpperCase(), items: v });

  /* ---------------- shared animation timeline ---------------- */
  const T_SESSION = 2.0; // first session starts once the headline has landed
  const SLOT = 6.6; // seconds per session
  const CYCLE = SLOT * sessions.length;
  const TYPE_CPS = 24;
  // relative times inside a slot for session i
  const sessionTimes = sessions.map(([code, ms]) => {
    const cmd = `ship ${code} --milestone ${ms}`;
    const typeStart = 0.15;
    const typeEnd = typeStart + cmd.length / TYPE_CPS;
    let tt = typeEnd + 0.3;
    const st = STAGES.map((s) => {
      const a = tt;
      const b = tt + s.dur;
      tt = b + 0.1;
      return { a, b };
    });
    const commit = st[st.length - 1].b;
    return { cmd, typeStart, typeEnd, st, commit, tag: commit + 0.15, out: SLOT - 0.55 };
  });
  const firstCommitAt = T_SESSION + sessionTimes[0].commit;

  const build = (mode, isCompact) => {
    const t = themes[mode];
    const W = isCompact ? compact.width : t.width;
    const P = isCompact ? compact.pad : t.pad;
    const fs = isCompact ? compact.fontSizes : t.fontSizes;
    const C = (k) => t[k] ?? k;
    const parts = [];
    const css = [];
    const pct = (sec) => r2(Math.max(0, Math.min(100, (sec / CYCLE) * 100)));
    /** keyframes in seconds of the shared cycle: stops = [[sec, decl, timing?]] */
    const kf = (name, stops) => `@keyframes ${name}{${stops.map(([s, d, tf]) => `${pct(s)}%{${d}${tf ? `;animation-timing-function:${tf}` : ''}}`).join('')}}`;
    const loop = (name, delay, staticDecl = '', extra = '') =>
      `.${name}{${staticDecl}${staticDecl ? ';' : ''}animation:${name} ${r2(CYCLE)}s linear ${r2(delay)}s infinite both${extra}}`;

    /* ===== top bar ===== */
    const TB = isCompact ? 36 : 32;
    parts.push(rect({ x: 0, y: 0, w: W, h: TB, fill: 'panel', mode }));
    parts.push(hline({ x: 0, y: TB, w: W, stroke: 'border', mode }));
    let x = P;
    if (!isCompact) {
      [0, 1, 2].forEach((i) => parts.push(`<circle cx="${P + 4 + i * 12}" cy="${TB / 2}" r="3.5" fill="${t.borderStrong}"/>`));
      x = P + 44;
    }
    const keyLab = 'ESKO';
    const kh = isCompact ? 20 : 16;
    const kw = Math.ceil(textWidthMax(keyLab, fs.sm, { letterSpacing: 0.8 }) + 14);
    parts.push(rect({ x, y: (TB - kh) / 2, w: kw, h: kh, r: t.radius.key, fill: 'amber', mode }));
    parts.push(text({ x: x + kw / 2, y: baseline((TB - kh) / 2, kh, fs.sm), text: keyLab, size: fs.sm, weight: 700, fill: 'onAmber', anchor: 'middle', letterSpacing: 0.8, mode }));
    x += kw + 7;
    parts.push(`<text x="${x}" y="${baseline(0, TB, fs.sm)}" font-size="${fs.sm}" font-weight="700" letter-spacing="0.6" fill="${t.amber}"${glow(mode)}>&lt;GO&gt;</text>`);
    x += Math.ceil(textWidthMax('<GO>', fs.sm, { letterSpacing: 0.6 })) + 14;
    if (!isCompact) {
      parts.push(vline({ x, y: 9, h: TB - 18, stroke: 'borderStrong', mode }));
      x += 13;
      parts.push(
        `<text x="${x}" y="${baseline(0, TB, fs.sm)}" font-size="${fs.sm}">` +
          `<tspan fill="${t.text}" font-weight="700">${esc(content.name ?? 'EsKo')}</tspan>` +
          `<tspan fill="${t.textFaint}"> · </tspan><tspan fill="${t.textDim}">JKT</tspan>` +
          `<tspan fill="${t.textFaint}"> · UTC+7</tspan></text>`,
      );
    }
    // right: live dot + sync stamp
    const syncRaw = String(stats.syncLabel ?? '');
    const sync = isCompact ? `SYNC ${syncRaw.replace(/ \d{4} /, ' ')}`.trim() : `SYNC ${syncRaw}`.trim();
    const syncX = W - P;
    const syncLs = isCompact ? 0.2 : 0.4;
    parts.push(text({ x: syncX, y: baseline(0, TB, fs.xs), text: sync, size: fs.xs, fill: 'textFaint', anchor: 'end', letterSpacing: syncLs, mode }));
    const dotX = syncX - textWidthMax(sync, fs.xs, { letterSpacing: syncLs }) - 9;
    parts.push(`<circle cx="${r2(dotX)}" cy="${TB / 2}" r="3" fill="${t.green}" class="fx-pulse"/>`);
    parts.push(`<circle cx="${r2(dotX)}" cy="${TB / 2}" r="6" fill="none" stroke="${t.green}" stroke-opacity=".35" class="fx-pulse" style="animation-delay:1.2s"/>`);

    /* ===== passive function-key legend (desktop only) ===== */
    let top = TB + 1;
    if (!isCompact) {
      const MB = TB + 1;
      const MH = 22;
      parts.push(rect({ x: 0, y: MB, w: W, h: MH, fill: 'bg', mode }));
      parts.push(hline({ x: 0, y: MB + MH, w: W, stroke: 'border', mode }));
      const menu = ['HERO', 'ABOUT', 'WORK', 'BUILD', 'STACKS', 'ACTIVITY', 'CONTACT'];
      let mx = P;
      menu.forEach((m, i) => {
        const lw = textWidthMax(m, fs.xs, { letterSpacing: 0.6 });
        const cw = 14;
        parts.push(rect({ x: mx, y: MB + 5, w: cw, h: MH - 10, r: t.radius.key, fill: 'none', stroke: 'border', mode }));
        parts.push(text({ x: mx + cw / 2, y: baseline(MB + 5, MH - 10, fs.xs), text: String(i + 1), size: 'xs', fill: 'textFaint', anchor: 'middle', mode }));
        parts.push(text({ x: mx + cw + 5, y: baseline(MB, MH, fs.xs), text: m, size: 'xs', fill: 'textFaint', letterSpacing: 0.6, mode }));
        mx += Math.ceil(cw + 5 + lw) + 16;
      });
      top = MB + MH + 1;
    }

    /* ===== console ===== */
    const cx = P;
    const RPX = 596; // profile panel x (desktop)
    const cw = isCompact ? W - 2 * P : RPX - 16 - cx;
    let y = top + (isCompact ? 26 : 24);
    const who = typeText({ x: cx, y, prefix: '>', text: 'whoami', mode, start: 0.3, cps: 14, size: fs.md, fill: 'text' });
    parts.push(who.svg);
    let tt = who.end + 0.2; // ~0.95s

    // title: one <text>, tspans flow on the real font metrics (no textLength stretching)
    y += isCompact ? 34 : 42;
    const nm = content.name ?? 'EsKo';
    const titleSize = isCompact ? 24 : 32;
    const ttl = textWidthMax(`${nm} · ${headTitle}`, titleSize) <= cw ? headTitle : fitText(headTitle, cw - textWidthMax(`${nm} · `, titleSize), titleSize);
    const titleSpans = (ghost) =>
      `<tspan fill="${t.text}"${ghost ? ' fill-opacity="0"' : ''}>${esc(nm)}</tspan>` +
      `<tspan fill="${t.textFaint}" font-weight="400"${ghost ? ' fill-opacity="0"' : ''}> · </tspan>` +
      `<tspan fill="${t.amber}">${esc(ttl)}</tspan>`;
    parts.push(
      `<g class="fx-rise" style="${anim({ delay: tt, dur: 0.4 })}">` +
        `<text x="${cx}" y="${y}" font-size="${titleSize}" font-weight="700">${titleSpans(false)}</text>` +
        // dark: the same line again with only the amber run visible, through the glow filter
        (glow(mode) ? `<text x="${cx}" y="${y}" font-size="${titleSize}" font-weight="700"${glow(mode)} aria-hidden="true">${titleSpans(true)}</text>` : '') +
        `</g>`,
    );
    tt += 0.15;
    sentences.forEach((s, si) => {
      const size = si === 0 ? (isCompact ? fs.lg : 16) : fs.md;
      const lines = wrapText(s, cw, size, { maxLines: isCompact ? 3 : 2 });
      lines.forEach((ln) => {
        y += si === 0 ? (isCompact ? 24 : 27) : 20;
        parts.push(`<g class="fx-rise" style="${anim({ delay: tt, dur: 0.35 })}">${text({ x: cx, y, text: ln, size, fill: si === 0 ? 'text' : 'textDim', weight: si === 0 ? 700 : undefined, mode })}</g>`);
        tt += 0.12;
      });
    });

    /* ----- agent sessions (loop) ----- */
    y += isCompact ? 32 : 34;
    const cmdY = y;
    const stageSize = fs.md;
    const stageLH = isCompact ? 22 : 24;
    // stage rows: desktop one line, compact wraps after two stages
    const stageRows = isCompact ? [STAGES.slice(0, 2), STAGES.slice(2)] : [STAGES];
    const stagesY0 = cmdY + stageLH;
    const consoleBottom = stagesY0 + (stageRows.length - 1) * stageLH + (isCompact ? 12 : 10);
    const flashes = []; // [{code, slotStart, commit}]
    sessions.forEach(([code], si) => {
      const tm = sessionTimes[si];
      const id = `hs${si}`;
      const g = [];
      // prompt line: text + cover that collapses with steps()
      const px = fs.md;
      const pre = '> ';
      const n = tm.cmd.length;
      const coverX = cx + cells(pre) * px * 0.54 - 1;
      const coverW = Math.max(n * px * 0.58, textWidthMax(pre + tm.cmd, px) - (coverX - cx)) + 3;
      g.push(`<text x="${cx}" y="${cmdY}" font-size="${px}" fill="${t.text}"><tspan fill="${t.amber}">${esc(pre)}</tspan>${esc(tm.cmd)}</text>`);
      g.push(
        `<g class="${id}-cov">` +
          rect({ x: coverX, y: cmdY - px * 0.95, w: coverW, h: px * 1.35, fill: 'bg', mode }) +
          rect({ x: coverX, y: cmdY - px * 0.95, w: coverW, h: px * 1.35, fill: 'url(#fx-tex)', mode }) +
          `</g>`,
      );
      css.push(
        kf(`${id}-cov`, [
          [0, 'transform:scaleX(1)'],
          [tm.typeStart, 'transform:scaleX(1)', `steps(${n},end)`],
          [tm.typeEnd, 'transform:scaleX(0)'],
          [CYCLE, 'transform:scaleX(0)'],
        ]),
        `.${id}-cov{transform-box:fill-box;transform-origin:100% 50%;transform:scaleX(0);animation:${id}-cov ${r2(CYCLE)}s linear ${r2(T_SESSION + si * SLOT)}s infinite both}`,
      );
      // stage rows: each stage = ◆ + label (dim while running) + ✓, all tspans in one <text>
      let k = 0;
      stageRows.forEach((row, ri) => {
        const spans = [];
        row.forEach((st, j) => {
          const { a, b } = tm.st[k];
          const sid = `${id}-s${k}`;
          css.push(
            kf(`${sid}-in`, [[0, 'fill-opacity:0'], [a, 'fill-opacity:0'], [a + 0.12, 'fill-opacity:1'], [CYCLE, 'fill-opacity:1']]),
            loop(`${sid}-in`, T_SESSION + si * SLOT),
            kf(`${sid}-lab`, [[0, `fill-opacity:0;fill:${t.textFaint}`], [a, `fill-opacity:0;fill:${t.textFaint}`], [a + 0.12, `fill-opacity:1;fill:${t.textFaint}`], [b, `fill-opacity:1;fill:${t.textFaint}`], [b + 0.08, `fill-opacity:1;fill:${t.text}`], [CYCLE, `fill-opacity:1;fill:${t.text}`]]),
            loop(`${sid}-lab`, T_SESSION + si * SLOT),
            kf(`${sid}-ok`, [[0, 'fill-opacity:0'], [b, 'fill-opacity:0'], [b + 0.1, 'fill-opacity:1'], [CYCLE, 'fill-opacity:1']]),
            loop(`${sid}-ok`, T_SESSION + si * SLOT),
          );
          spans.push(
            `<tspan class="${sid}-in" fill="${t.amber}">◆ </tspan>` +
              `<tspan class="${sid}-lab" fill="${t.text}">${esc(st.label)}</tspan>` +
              `<tspan class="${sid}-ok" fill="${t.green}" font-weight="700"> ✓</tspan>` +
              (j < row.length - 1 ? '<tspan>  </tspan>' : ''),
          );
          k++;
        });
        const ry = stagesY0 + ri * stageLH;
        g.push(`<text x="${cx}" y="${ry}" font-size="${stageSize}" fill="${t.text}">${spans.join('')}</text>`);
      });
      // SHIPPED tag after the last row (worst-case width, so it never overlaps)
      const lastRow = stageRows[stageRows.length - 1];
      const lastW = textWidthMax(lastRow.map((s) => `◆ ${s.label} ✓`).join('  '), stageSize);
      const tagTxt = 'SHIPPED';
      const tagW = Math.ceil(textWidthMax(tagTxt, fs.xs, { letterSpacing: 0.6 }) + 12);
      const tagX = cx + lastW + 14;
      if (tagX + tagW <= cx + cw) {
        const ty = stagesY0 + (stageRows.length - 1) * stageLH;
        const th = isCompact ? 19 : 15;
        g.push(
          `<g class="${id}-tag">` +
            rect({ x: tagX, y: ty - th + 3.5, w: tagW, h: th, r: t.radius.chip, fill: 'none', stroke: 'green', mode }) +
            text({ x: tagX + tagW / 2, y: baseline(ty - th + 3.5, th, fs.xs), text: tagTxt, size: fs.xs, weight: 700, fill: 'green', anchor: 'middle', letterSpacing: 0.6, mode }) +
            `</g>`,
        );
        css.push(kf(`${id}-tag`, [[0, 'opacity:0'], [tm.tag, 'opacity:0'], [tm.tag + 0.25, 'opacity:1'], [CYCLE, 'opacity:1']]), loop(`${id}-tag`, T_SESSION + si * SLOT));
      }
      // the whole session group: visible for its slot only. Static: first session on, others off.
      css.push(
        kf(`${id}`, [[0, 'opacity:0'], [0.12, 'opacity:1'], [tm.out, 'opacity:1'], [tm.out + 0.35, 'opacity:0'], [CYCLE, 'opacity:0']]),
        loop(id, T_SESSION + si * SLOT, si === 0 ? '' : 'opacity:0'),
      );
      parts.push(`<g class="${id}">${g.join('')}</g>`);
      flashes.push({ code: sessions[si][0], si, commit: tm.commit });
    });
    // soft amber wash over the console (dark only); drawn on top so typing covers blend with it
    if (mode === 'dark') parts.push(`<rect x="0" y="${top}" width="${isCompact ? W : RPX - 8}" height="${consoleBottom - top}" fill="url(#hero-wash)"/>`);

    /* ===== profile quote panel (desktop, right) ===== */
    let panelBottom = consoleBottom;
    if (!isCompact) {
      const RPW = W - P - RPX;
      const RPY = top + 12;
      const rows = [
        { k: 'CODE BY AGENTS', v: agentPct, fill: 'amber' },
        { k: 'COMMITS', v: fmtNumber(tot.commits), tick: true },
        { k: 'ACTIVE DAYS', v: fmtNumber(tot.activeDays) },
        { k: 'IN PRODUCTION', v: `${inProd} APPS` },
        { k: 'PRIVATE WORK', v: fmtPct(tot.privateShare) },
      ];
      const rowH = 18;
      const hdrH = 24;
      const chartH = 22;
      const RPH = Math.max(consoleBottom - RPY, hdrH + 6 + rows.length * rowH + 8 + 14 + chartH + 10);
      parts.push(panel({ x: RPX, y: RPY, w: RPW, h: RPH, mode }));
      parts.push(text({ x: RPX + 10, y: baseline(RPY, hdrH, fs.sm), text: 'PROFILE', size: 'sm', weight: 700, fill: 'amber', letterSpacing: 0.6, mode }));
      parts.push(text({ x: RPX + RPW - 10, y: baseline(RPY, hdrH, fs.xs), text: 'ESKO IJ <EQUITY>', size: 'xs', fill: 'textFaint', anchor: 'end', letterSpacing: 0.4, mode }));
      parts.push(hline({ x: RPX + 1, y: RPY + hdrH, w: RPW - 2, stroke: 'border', mode }));
      const pStart = 1.45;
      rows.forEach((r, i) => {
        const ry = RPY + hdrH + 4 + i * rowH;
        if (i % 2 === 1) parts.push(rect({ x: RPX + 1, y: ry, w: RPW - 2, h: rowH, fill: 'panelAlt', mode }));
        const by = baseline(ry, rowH, fs.sm);
        parts.push(
          `<g class="fx-fade" style="${anim({ delay: pStart + i * t.motion.stagger, dur: 0.4 })}">` +
            text({ x: RPX + 10, y: by - 0.5, text: r.k, size: 'xs', fill: 'textFaint', letterSpacing: 0.5, maxWidth: RPW - 80, mode }) +
            text({ x: RPX + RPW - 10, y: by, text: r.v, size: 'sm', weight: 700, fill: r.fill ?? 'text', anchor: 'end', cls: r.tick ? 'hero-tick' : undefined, mode }) +
            `</g>`,
        );
      });
      // live tick: COMMITS flashes green for ~0.6s every 6s
      css.push(`@keyframes hero-tick{0%{fill:${t.green}}10%,100%{fill:${t.text}}}.hero-tick{animation:hero-tick 6s ease-out ${r2(firstCommitAt)}s infinite}`);
      // weekly contribution bars since the week before the first project commit
      const chTop = RPY + hdrH + 4 + rows.length * rowH + 8;
      parts.push(text({ x: RPX + 10, y: chTop + 9, text: `CONTRIB / WEEK · LAST ${contribWeeks.length}W`, size: 'xs', fill: 'textFaint', letterSpacing: 0.4, maxWidth: RPW - 20, mode }));
      const barsY = chTop + 14;
      const barsH = RPY + RPH - 10 - barsY;
      const nb = contribWeeks.length || 1;
      const bw = (RPW - 20) / nb;
      const bmax = Math.max(1, ...contribWeeks);
      parts.push(hline({ x: RPX + 10, y: barsY + barsH, w: RPW - 20, stroke: 'border', mode }));
      contribWeeks.forEach((v, i) => {
        const h = v > 0 ? Math.max(1.5, (v / bmax) * barsH) : 0;
        if (!h) return;
        const last = i === nb - 1;
        parts.push(
          rect({
            x: r2(RPX + 10 + i * bw + 1),
            y: r2(barsY + barsH - h),
            w: r2(Math.max(1, bw - 2)),
            h: r2(h),
            fill: last ? 'amber' : 'amberDim',
            opacity: last ? 1 : 0.85,
            cls: 'fx-grow',
            style: anim({ delay: pStart + 0.3 + i * 0.03, dur: 0.5 }),
            mode,
          }),
        );
      });
      panelBottom = Math.max(consoleBottom, RPY + RPH);
    }

    /* ===== watchlist ===== */
    const WY = panelBottom + (isCompact ? 14 : 10);
    const WX = P;
    const WW = W - 2 * P;
    const whH = isCompact ? 30 : 24;
    const colH = isCompact ? 24 : 19;
    const rH = isCompact ? 28 : 21;
    const WH = whH + colH + projects.length * rH + 5;
    parts.push(panel({ x: WX, y: WY, w: WW, h: WH, mode }));
    parts.push(rect({ x: WX + 1, y: WY + 1, w: 3, h: whH - 1, fill: 'amber', mode }));
    parts.push(`<text x="${WX + 12}" y="${baseline(WY, whH, fs.sm)}" font-size="${fs.sm}" font-weight="700" letter-spacing="0.6" fill="${t.amber}"${glow(mode)}>WATCHLIST</text>`);
    parts.push(text({ x: WX + 12 + textWidthMax('WATCHLIST ', fs.sm, { letterSpacing: 0.6 }) + 4, y: baseline(WY, whH, fs.xs), text: '<GO>', size: fs.xs, fill: 'amber', letterSpacing: 0.4, mode }));
    const pubN = (content.projects ?? []).filter((p) => p.public).length;
    const meta = isCompact ? `${projects.length} PROJECTS · ${pubN} PUBLIC` : `${projects.length} PROJECTS · ${pubN} PUBLIC · COMMITS ALL-TIME · 4W = LAST 4 WEEKS`;
    parts.push(text({ x: WX + WW - 12, y: baseline(WY, whH, fs.xs), text: meta, size: fs.xs, fill: 'textFaint', anchor: 'end', letterSpacing: 0.3, maxWidth: WW - 160, mode }));
    parts.push(hline({ x: WX + 1, y: WY + whH, w: WW - 2, stroke: 'border', mode }));

    const sparkW = isCompact ? 60 : WX + WW - 12 - (WX + 676);
    const col = isCompact
      ? { code: WX + 12, status: WX + 82, commits: WX + WW - 12 - sparkW - 14, spark: WX + WW - 12 - sparkW }
      : { code: WX + 12, name: WX + 72, status: WX + 478, commits: WX + 596, last4: WX + 652, spark: WX + 676 };
    const sw = isCompact ? 66 : 50;
    const chY = WY + whH;
    const chB = baseline(chY, colH, fs.xs);
    const ch = (x0, s, anchor) => text({ x: x0, y: chB, text: s, size: fs.xs, fill: 'textFaint', anchor, letterSpacing: 0.6, mode });
    if (isCompact) parts.push(ch(col.code, 'CODE'), ch(col.status, 'STATUS'), ch(col.commits, 'COMMITS', 'end'), ch(col.spark, '16W'));
    else parts.push(ch(col.code, 'CODE'), ch(col.name, 'PROJECT'), ch(col.status, 'STATUS'), ch(col.commits, 'COMMITS', 'end'), ch(col.last4, '4W', 'end'), ch(col.spark, 'COMMITS / WK · 16W'));
    parts.push(hline({ x: WX + 1, y: chY + colH, w: WW - 2, stroke: 'border', mode }));

    const rowsAt = firstCommitAt - 1.0; // rows land just before the first commit, so its row flashes as it arrives
    projects.forEach((p, i) => {
      const ry = chY + colH + 2 + i * rH;
      const by = baseline(ry, rH, fs.md);
      const d0 = rowsAt + i * t.motion.stagger;
      const rowParts = [];
      if (i % 2 === 1) rowParts.push(rect({ x: WX + 1, y: ry, w: WW - 2, h: rH, fill: 'panelAlt', mode }));
      rowParts.push(`<text x="${col.code}" y="${by}" font-size="${fs.md}" font-weight="700" fill="${t.amber}">${esc(p.code)}</text>`);
      if (!isCompact) rowParts.push(text({ x: col.name, y: baseline(ry, rH, fs.sm), text: p.line, size: 'sm', fill: 'text', maxWidth: col.status - col.name - 12, mode }));
      const tagH = isCompact ? rH - 10 : rH - 9;
      rowParts.push(rect({ x: col.status + 0.5, y: ry + (rH - tagH) / 2, w: sw - 1, h: tagH, r: t.radius.chip, fill: 'none', stroke: p.status.fill === 'textDim' ? 'borderStrong' : p.status.fill, opacity: 0.9, mode }));
      rowParts.push(text({ x: col.status + sw / 2, y: baseline(ry + (rH - tagH) / 2, tagH, fs.xs), text: p.status.label, size: fs.xs, weight: 700, fill: p.status.fill, anchor: 'middle', letterSpacing: 0.5, mode }));
      rowParts.push(text({ x: col.commits, y: by, text: fmtNumber(p.commits), size: fs.md, weight: 700, fill: 'text', anchor: 'end', mode }));
      if (!isCompact) {
        // last 4 weeks as a plain count: neutral colour, no up/down verdict on finished bursts
        rowParts.push(text({ x: col.last4, y: baseline(ry, rH, fs.sm), text: p.last4 > 0 ? fmtNumber(p.last4) : '—', size: 'sm', fill: p.last4 > 0 ? 'textDim' : 'textFaint', anchor: 'end', mode }));
      }
      parts.push(`<g class="fx-fade" style="${anim({ delay: d0, dur: 0.35 })}">${rowParts.join('')}</g>`);

      // sparkline in the project's status colour: draw-on line, fading area, end dot
      const sh = rH - (isCompact ? 10 : 8);
      const sy = ry + (rH - sh) / 2;
      const sc = C(p.status.spark);
      const { d, area, points } = sparkPath(p.weekly, sparkW, sh, 2);
      const [lx, ly] = points[points.length - 1];
      parts.push(
        `<g transform="translate(${r2(col.spark)} ${r2(sy)})">` +
          `<line x1="0" y1="${r2(sh - 1.5)}" x2="${r2(sparkW)}" y2="${r2(sh - 1.5)}" stroke="${t.border}" stroke-width="1" stroke-dasharray="2 3"/>` +
          `<g class="fx-fade" style="${anim({ delay: d0 + 0.9, dur: 0.6 })}"><path d="${area}" fill="${sc}" opacity="${mode === 'dark' ? 0.16 : 0.13}"/></g>` +
          `<path d="${d}" pathLength="1" fill="none" stroke="${sc}" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round" class="fx-draw" style="${anim({ delay: d0 + 0.15, dur: 1.1 })}"/>` +
          `<circle cx="${lx}" cy="${ly}" r="2.2" fill="${sc}" class="fx-fade" style="${anim({ delay: d0 + 1.2, dur: 0.2 })}"/>` +
          `</g>`,
      );
      // each agent session flashes its row when its commit lands, every cycle
      const fl = flashes.find((f) => f.code === p.code);
      if (fl) {
        const id = `hf${fl.si}`;
        css.push(
          kf(id, [[0, 'opacity:0'], [fl.commit, 'opacity:0'], [fl.commit + 0.2, 'opacity:1'], [fl.commit + 1.8, 'opacity:0'], [CYCLE, 'opacity:0']]),
          loop(id, T_SESSION + fl.si * SLOT, 'opacity:0'),
        );
        parts.push(`<g class="${id}">${rect({ x: WX + 1, y: ry, w: WW - 2, h: rH, fill: 'amberWash', mode })}${rect({ x: WX + 1, y: ry, w: 2, h: rH, fill: 'amber', mode })}</g>`);
      }
    });

    /* ===== ticker tape ===== */
    const TY = WY + WH + (isCompact ? 12 : 10);
    const TH = isCompact ? 30 : 26;
    const tsz = fs.sm;
    const tb = baseline(0, TH, tsz);
    const nodes = [];
    const layoutOnce = (off) => {
      const out = [];
      let tx = off;
      for (const g of groups) {
        out.push(`<text x="${r2(tx)}" y="${tb}" font-size="${fs.xs}" font-weight="700" letter-spacing="0.6" fill="${t.amber}">${esc(g.label)}</text>`);
        tx += textWidthMax(g.label, fs.xs, { letterSpacing: 0.6 }) + 12;
        g.items.forEach((it, k) => {
          out.push(`<text x="${r2(tx)}" y="${r2(tb - 1)}" font-size="${r2(tsz * 0.62)}" fill="${t.green}">▲</text>`);
          tx += tsz * 0.62 * 0.62 + 5;
          out.push(`<text x="${r2(tx)}" y="${tb}" font-size="${tsz}" fill="${t.text}">${esc(it)}</text>`);
          tx += textWidthMax(it, tsz);
          if (k < g.items.length - 1) {
            out.push(`<text x="${r2(tx + 6)}" y="${tb}" font-size="${tsz}" fill="${t.textFaint}">·</text>`);
            tx += 20;
          }
        });
        out.push(`<text x="${r2(tx + 12)}" y="${tb}" font-size="${tsz}" fill="${t.borderStrong}">│</text>`);
        tx += 32;
      }
      return { out, width: tx - off };
    };
    const unit = Math.ceil(layoutOnce(0).width);
    const reps = Math.max(1, Math.ceil(W / unit));
    const period = unit * reps;
    const labW = isCompact ? 82 : 96;
    for (let k = 0; k < reps * 2; k++) nodes.push(...layoutOnce(k * unit + (isCompact ? 20 : 34)).out);
    const speed = 34; // px / s
    css.push(`@keyframes hero-scroll{from{transform:translateX(0)}to{transform:translateX(-${period}px)}}`);
    css.push(`.hero-track{animation:hero-scroll ${r2(period / speed)}s linear infinite}`);

    parts.push(rect({ x: 0, y: TY, w: W, h: TH, fill: 'panel', mode }));
    parts.push(hline({ x: 0, y: TY, w: W, stroke: 'border', mode }));
    parts.push(`<g clip-path="url(#hero-tk-clip)"><g transform="translate(${labW} ${TY})"><g class="hero-track">${nodes.join('')}</g></g></g>`);
    parts.push(`<rect x="${labW}" y="${TY + 1}" width="28" height="${TH - 1}" fill="url(#hero-fadeL)"/>`);
    parts.push(`<rect x="${W - 40}" y="${TY + 1}" width="40" height="${TH - 1}" fill="url(#hero-fadeR)"/>`);
    const tkw = Math.ceil(textWidthMax('STACK', fs.xs, { letterSpacing: 0.8 }) + 14);
    parts.push(rect({ x: P, y: TY + 6, w: tkw, h: TH - 12, r: t.radius.key, fill: 'amber', mode }));
    parts.push(text({ x: P + tkw / 2, y: baseline(TY + 6, TH - 12, fs.xs), text: 'STACK', size: fs.xs, weight: 700, fill: 'onAmber', anchor: 'middle', letterSpacing: 0.8, mode }));
    parts.push(vline({ x: labW - 8, y: TY + 6, h: TH - 12, stroke: 'border', mode }));

    const H = TY + TH;
    const defs =
      `<radialGradient id="hero-wash" cx="0.28" cy="0.32" r="0.62"><stop offset="0" stop-color="${t.amber}" stop-opacity="0.07"/><stop offset="1" stop-color="${t.amber}" stop-opacity="0"/></radialGradient>` +
      `<clipPath id="hero-tk-clip"><rect x="${labW}" y="${TY + 1}" width="${W - labW}" height="${TH - 1}"/></clipPath>` +
      `<linearGradient id="hero-fadeL" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${t.panel}"/><stop offset="1" stop-color="${t.panel}" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="hero-fadeR" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${t.panel}" stop-opacity="0"/><stop offset="1" stop-color="${t.panel}"/></linearGradient>`;

    const desc =
      `${content.headline ?? ''} Terminal-style hero: agent sessions take turns shipping ${sessions.map(([c, m]) => `${c} ${m}`).join(', ')} through plan, build, security and code review, and commit. ` +
      `Watchlist: ${projects.map((p) => `${p.code} ${fmtNumber(p.commits)} commits`).join(', ')}. ` +
      `Stack tape: ${groups.map((g) => g.items.join(', ')).join('; ')}.`;

    return svgDoc({
      width: W,
      height: H,
      mode,
      title: `${content.name ?? 'EsKo'}: ${headTitle}`,
      desc,
      style: css.join(''),
      defs,
      body: parts.join(''),
    });
  };

  const cells = lib.cells;
  const out = [];
  for (const mode of ['dark', 'light']) out.push({ file: `${NAME}-${mode}.svg`, svg: build(mode, false) });
  for (const mode of ['dark', 'light']) out.push({ file: `${NAME}-compact-${mode}.svg`, svg: build(mode, true) });
  return out;
}
