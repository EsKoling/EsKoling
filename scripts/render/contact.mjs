// Contact section (page order 7): a framed contact panel, two terminal-key buttons, the page footer.
//
//   contact-{dark,light}.svg            840   [7] CONTACT ...... Open to projects & roles ●
//                                             AVAILABLE FOR (content.contact.availableFor) | REACH facts
//   contact-compact-{dark,light}.svg    420   same, stacked, >= 13px
//   btn-email-{dark,light}.svg          414x60 amber key: [envelope keycap] EMAIL  <address>     ->
//   btn-linkedin-{dark,light}.svg       414x60 amber key: [profile keycap]  LINKEDIN  /in/<slug>  ↗
//   btn-*-compact-{dark,light}.svg      200x60 keycap + label only (phones; shown at 49% too)
//   footer-{dark,light}.svg             840x36 ● SYNC <stats.syncLabel> ...... directed by EsKo
//   footer-compact-{dark,light}.svg     420
//
// The README shows the two buttons side by side at width="49%" directly under the panel.
// Buttons are drawn as a physical key: a face with a 3px lip, an amber keycap, a faint scanline
// texture and (dark only) a soft amber halo. The doc background is transparent around the key. A
// quiet sheen sweeps across the face every few seconds; its static CSS is the end state (off the
// face), so reduced motion shows a plain key.

export default function render(ctx) {
  const { lib, themes, content, stats } = ctx;
  const { svgDoc, panelHeader, panel, text, rect, hline, dot, esc, r2, fitText, textWidthMax, baseline, fmtDate, anim, compact } = lib;

  const contact = content.contact ?? {};
  const email = String(contact.email ?? '');
  const linkedinUrl = String(contact.linkedin ?? '');
  const slug = (linkedinUrl.match(/linkedin\.com(\/in\/[^/?#]+)/i)?.[1] ?? linkedinUrl).replace(/\/$/, '');
  const owner = content.name ?? 'EsKo';
  const sync = stats?.syncLabel ?? (stats?.generatedAt ? fmtDate(stats.generatedAt) : '');
  const status = String(contact.status ?? 'Open to projects & roles');
  const available = (contact.availableFor ?? []).map(String).slice(0, 4);
  // "Jakarta · UTC+7" -> key/value facts
  const noteBits = String(contact.note ?? 'Jakarta · UTC+7').split('·').map((s) => s.trim()).filter(Boolean);
  const facts = noteBits.map((b) => {
    if (/^utc|wib/i.test(b)) return { k: 'TIMEZONE', v: b };
    if (/repl/i.test(b)) return { k: 'RESPONSE', v: b.replace(/^replies\s*/i, '') };
    return { k: 'BASE', v: b };
  });
  facts.push({ k: 'CHANNEL', v: 'email or LinkedIn ↓' });

  const out = [];
  const push = (name, build) => {
    for (const mode of ['dark', 'light']) out.push({ file: `${name}-${mode}.svg`, svg: build(mode, themes[mode]) });
  };

  /* ---------------------------------------------------------------- */
  /* contact panel                                                     */
  /* ---------------------------------------------------------------- */
  const subPanel = ({ x, y, w, h, label, mode, size, titleH }) => {
    const t = themes[mode];
    return (
      panel({ x, y, w, h, mode }) +
      rect({ x: x + 1, y: y + 1, w: w - 2, h: titleH - 1, fill: 'panelAlt', mode, r: 3 }) +
      hline({ x: x + 1, y: y + titleH, w: w - 2, stroke: 'border', mode }) +
      `<text x="${x + 12}" y="${baseline(y, titleH, size)}" font-size="${size}" font-weight="700" letter-spacing="${t.letterSpacing.caps}" fill="${t.amber}"${lib.glow(mode)}>${esc(label)}</text>`
    );
  };

  const contactPanel = (mode, t, isCompact) => {
    const W = isCompact ? compact.width : t.width;
    const P = isCompact ? compact.pad : t.pad;
    const fs = isCompact ? compact.fontSizes : t.fontSizes;
    const inner = W - 2 * P;
    const parts = [];
    let y = isCompact ? 10 : 14;
    const hdr = isCompact
      ? panelHeader({ x: P, y, w: inner, fkey: '7', label: 'Contact', size: fs.sm, metaSize: fs.xs, h: compact.headerHeight, mode })
      : panelHeader({ x: P, y, w: inner, fkey: '7', label: 'Contact', mode });
    parts.push(hdr.svg);
    // status at the right of the header (desktop) or as the first line (compact)
    const hh = isCompact ? compact.headerHeight : t.headerHeight;
    const by = baseline(y, hh, fs.sm);
    if (!isCompact) {
      const dotX = W - P - 3;
      parts.push(`<text x="${dotX - 10}" y="${by}" font-size="${fs.sm}" text-anchor="end" fill="${t.text}">${esc(status)}</text>`);
      parts.push(dot({ x: dotX, y: r2(by - fs.sm * 0.35), r: 3, fill: 'green', mode, pulse: true }));
    }
    y += hdr.height + 12;
    if (isCompact) {
      parts.push(dot({ x: P + 4, y: r2(y + 6 - fs.sm * 0.35), r: 3.5, fill: 'green', mode, pulse: true }));
      parts.push(text({ x: P + 16, y: y + 6, text: status, size: fs.sm, weight: 700, fill: 'green', mode }));
      y += 20;
    }
    const titleH = isCompact ? 30 : 26;
    const rowH = isCompact ? 26 : 22;
    const leftW = isCompact ? inner : Math.round(inner * 0.6);
    const rightX = isCompact ? P : P + leftW + 12;
    const rightW = isCompact ? inner : inner - leftW - 12;
    const hL = titleH + 8 + available.length * rowH + 6;
    const hR = titleH + 8 + facts.length * rowH + 6;
    const h = isCompact ? null : Math.max(hL, hR);
    // AVAILABLE FOR
    parts.push(subPanel({ x: P, y, w: leftW, h: h ?? hL, label: 'AVAILABLE FOR', mode, size: fs.sm, titleH }));
    available.forEach((a, i) => {
      const ry = y + titleH + 4 + i * rowH;
      const b = baseline(ry, rowH, fs.md);
      parts.push(
        `<g class="fx-rise" style="${anim({ delay: 0.2 + i * 0.1 })}">` +
          text({ x: P + 12, y: b, text: '▸', size: fs.md, fill: 'amber', mode }) +
          text({ x: P + 12 + textWidthMax('▸ ', fs.md), y: b, text: a, size: fs.md, weight: 700, fill: 'text', maxWidth: leftW - 24 - textWidthMax('▸ ', fs.md), mode }) +
          `</g>`,
      );
    });
    // REACH facts
    const ry0 = isCompact ? y + hL + 10 : y;
    parts.push(subPanel({ x: rightX, y: ry0, w: rightW, h: h ?? hR, label: 'REACH', mode, size: fs.sm, titleH }));
    const keyW = isCompact ? 96 : 84;
    facts.forEach((f, i) => {
      const ry = ry0 + titleH + 4 + i * rowH;
      const b = baseline(ry, rowH, fs.sm);
      if (i > 0) parts.push(hline({ x: rightX + 12, y: Math.round(ry), w: rightW - 24, stroke: 'border', dash: '1 3', mode }));
      parts.push(
        `<g class="fx-fade" style="${anim({ delay: 0.4 + i * 0.08 })}">` +
          text({ x: rightX + 12, y: b, text: f.k, size: fs.xs, fill: 'textFaint', letterSpacing: 0.6, mode }) +
          text({ x: rightX + 12 + keyW, y: b, text: f.v, size: fs.sm, fill: f.k === 'RESPONSE' ? 'green' : 'text', weight: f.k === 'RESPONSE' ? 700 : undefined, maxWidth: rightW - 24 - keyW, mode }) +
          `</g>`,
      );
    });
    const H = Math.round((isCompact ? ry0 + hR : y + h) + (isCompact ? 12 : 14));
    return svgDoc({
      width: W,
      height: H,
      mode,
      title: 'Contact',
      desc: `Section 7, contact. ${status}. Available for: ${available.join('; ')}. ${facts.map((f) => `${f.k.toLowerCase()} ${f.v}`).join('; ')}.`,
      body: parts.join(''),
    });
  };
  push('contact', (mode, t) => contactPanel(mode, t, false));
  push('contact-compact', (mode, t) => contactPanel(mode, t, true));

  /* ---------------------------------------------------------------- */
  /* buttons                                                           */
  /* ---------------------------------------------------------------- */
  const BH = 60;
  const M = 6; // halo margin around the key
  const LIP = 3;

  const glyphs = {
    envelope: (c) =>
      `<rect x="1.5" y="3.5" width="13" height="9.5" rx="1" fill="none" stroke="${c}" stroke-width="1.5"/>` +
      `<path d="M2 4.5L8 9.2L14 4.5" fill="none" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`,
    profile: (c) =>
      `<circle cx="8" cy="5.2" r="2.9" fill="none" stroke="${c}" stroke-width="1.5"/>` +
      `<path d="M2.4 14.2C2.9 10.9 5.1 9.6 8 9.6S13.1 10.9 13.6 14.2" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>`,
  };
  const arrows = {
    go: (c) => `<path d="M2 8H13M9 4L13 8L9 12" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    out: (c) => `<path d="M4 12L12 4M6 4H12V10" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  };

  const button = ({ name, label, value, glyph, arrow, title, desc, BW, small }) =>
    push(name, (mode, t) => {
      const id = name.replace(/-compact$/, '-c');
      const fx = M;
      const fy = M - 2;
      const fw = BW - 2 * M;
      const fh = BH - 2 * M - LIP + 2;
      const R = t.radius.panel;
      const dark = mode === 'dark';
      const parts = [];
      if (dark) parts.push(rect({ x: fx, y: fy, w: fw, h: fh + LIP, r: R, fill: 'amber', opacity: 0.22, extra: { filter: `url(#${id}-halo)` }, mode }));
      parts.push(rect({ x: fx, y: fy + LIP, w: fw, h: fh, r: R, fill: dark ? '#7A4A0E' : 'amberDim', mode }));
      parts.push(rect({ x: fx, y: fy, w: fw, h: fh, r: R, fill: 'panel', mode }));
      parts.push(rect({ x: fx, y: fy, w: fw, h: fh, r: R, fill: `url(#${id}-tex)`, mode }));
      parts.push(rect({ x: fx, y: fy, w: fw, h: fh, r: R, fill: `url(#${id}-wash)`, mode }));
      parts.push(
        `<g clip-path="url(#${id}-face)"><g transform="translate(${fx} ${fy})"><g class="${id}-sheen">` +
          `<rect x="-70" y="0" width="56" height="${fh}" fill="url(#${id}-sheen)" transform="skewX(-18)"/>` +
          `</g></g></g>`,
      );
      parts.push(rect({ x: fx + 0.5, y: fy + 0.5, w: fw - 1, h: fh - 1, r: R - 0.5, fill: 'none', stroke: 'amber', strokeWidth: 1, mode, opacity: dark ? 0.9 : 1 }));
      const ks = 31;
      const kx = fx + 9;
      const ky = fy + Math.round((fh - ks - 2) / 2);
      parts.push(rect({ x: kx, y: ky + 2, w: ks, h: ks, r: t.radius.key + 1, fill: dark ? '#C27716' : '#7A3C00', mode }));
      parts.push(rect({ x: kx, y: ky, w: ks, h: ks, r: t.radius.key + 1, fill: `url(#${id}-cap)`, mode }));
      parts.push(`<rect x="${kx + 1}" y="${ky + 1}" width="${ks - 2}" height="1" fill="#FFFFFF" opacity="${dark ? 0.35 : 0.18}"/>`);
      parts.push(`<g transform="translate(${r2(kx + (ks - 16) / 2)} ${r2(ky + (ks - 16) / 2)})">${glyphs[glyph](t.onAmber)}</g>`);
      const ls = t.letterSpacing.caps;
      const lsz = small ? 15 : t.fontSizes.md;
      const by = baseline(fy, fh, lsz);
      const lx = kx + ks + 12;
      const arrowX = fx + fw - 12 - 16;
      const sepX = arrowX - 12;
      parts.push(`<text x="${lx}" y="${by}" font-size="${lsz}" font-weight="700" letter-spacing="${ls}" fill="${t.amber}"${lib.glow(mode)}>${esc(label)}</text>`);
      if (!small) {
        const vx = r2(lx + textWidthMax(label, lsz, { letterSpacing: ls }) + 10);
        parts.push(text({ x: vx, y: by, text: value, size: t.fontSizes.md, fill: 'text', weight: 600, maxWidth: sepX - 8 - vx, mode }));
      }
      parts.push(`<rect x="${sepX}" y="${fy + 10}" width="1" height="${fh - 20}" fill="${t.border}"/>`);
      parts.push(`<g transform="translate(${arrowX} ${r2(fy + (fh - 16) / 2)})">${arrows[arrow](t.amber)}</g>`);
      const defs =
        `<clipPath id="${id}-face"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="${R}"/></clipPath>` +
        `<pattern id="${id}-tex" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="${t.text}" opacity="${t.textureOpacity}"/></pattern>` +
        `<linearGradient id="${id}-wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.amber}" stop-opacity="${dark ? 0.12 : 0.07}"/><stop offset="1" stop-color="${t.amber}" stop-opacity="0"/></linearGradient>` +
        `<linearGradient id="${id}-cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark ? '#FFB13F' : '#A95A0A'}"/><stop offset="1" stop-color="${t.amber}"/></linearGradient>` +
        `<linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="0">` +
        `<stop offset="0" stop-color="${dark ? '#FFD9A0' : '#FFFFFF'}" stop-opacity="0"/>` +
        `<stop offset=".5" stop-color="${dark ? '#FFD9A0' : '#FFFFFF'}" stop-opacity="${dark ? 0.14 : 0.7}"/>` +
        `<stop offset="1" stop-color="${dark ? '#FFD9A0' : '#FFFFFF'}" stop-opacity="0"/></linearGradient>` +
        (dark ? `<filter id="${id}-halo" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter>` : '');
      const travel = fw + 140;
      const style =
        `@keyframes ${id}-sweep{0%{transform:translateX(0)}16%,100%{transform:translateX(${travel}px)}}` +
        `.${id}-sheen{transform:translateX(${travel}px);animation:${id}-sweep 8s cubic-bezier(.45,0,.25,1) 1.2s infinite both}`;
      return svgDoc({ width: BW, height: BH, mode, title, desc, defs, style, body: parts.join(''), frame: false, texture: 'none', bg: 'none' });
    });

  const btns = [
    { name: 'btn-email', label: 'EMAIL', value: email, glyph: 'envelope', arrow: 'go', title: `Email ${email}`, desc: `Button: send an email to ${email}.` },
    { name: 'btn-linkedin', label: 'LINKEDIN', value: slug, glyph: 'profile', arrow: 'out', title: `LinkedIn ${slug}`, desc: `Button: open the LinkedIn profile ${slug}.` },
  ];
  for (const b of btns) {
    button({ ...b, BW: 414, small: false });
    button({ ...b, name: `${b.name}-compact`, BW: 200, small: true });
  }

  /* ---------------------------------------------------------------- */
  /* footer                                                            */
  /* ---------------------------------------------------------------- */
  const footer = (mode, t, isCompact) => {
    const W = isCompact ? compact.width : t.width;
    const H = isCompact ? 58 : 36;
    const P = isCompact ? compact.pad : t.pad;
    const sz = isCompact ? compact.fontSizes.sm : t.fontSizes.sm;
    const by = isCompact ? 24 : baseline(0, H, sz);
    const parts = [];
    parts.push(dot({ x: P + 3, y: r2(by - sz * 0.35), r: 3, fill: 'green', mode, pulse: true }));
    parts.push(
      `<text x="${P + 14}" y="${by}" font-size="${sz}"><tspan font-weight="700" letter-spacing="${t.letterSpacing.caps}" fill="${t.amber}">SYNC</tspan><tspan fill="${t.text}"> ${esc(fitText(sync, isCompact ? 260 : 200, sz))}</tspan></text>`,
    );
    const prov =
      (isCompact ? '' : `auto-refreshed daily by GitHub Actions<tspan fill="${t.textFaint}"> · </tspan>`) +
      `built by agents, directed by <tspan font-weight="700" fill="${t.amber}">${esc(owner)}</tspan>`;
    parts.push(
      isCompact
        ? `<text x="${P}" y="${by + 21}" font-size="${sz}" fill="${t.textDim}">${prov}</text>`
        : `<text x="${W - P}" y="${by}" font-size="${sz}" text-anchor="end" fill="${t.textDim}">${prov}</text>`,
    );
    return svgDoc({
      width: W,
      height: H,
      mode,
      title: 'Footer',
      desc: `SYNC ${sync} · auto-refreshed daily by GitHub Actions · built by agents, directed by ${owner}`,
      body: parts.join(''),
    });
  };
  push('footer', (mode, t) => footer(mode, t, false));
  push('footer-compact', (mode, t) => footer(mode, t, true));

  return out;
}
