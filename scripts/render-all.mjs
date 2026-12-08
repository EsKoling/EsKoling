#!/usr/bin/env node
// Render every section SVG into assets/.
//
//   node scripts/render-all.mjs                 render all modules in scripts/render/
//   node scripts/render-all.mjs --only hero     render scripts/render/hero.mjs only (repeatable / comma list)
//   node scripts/render-all.mjs --out <dir>     write somewhere other than assets/ (previews)
//
// Each module: export default function render(ctx) -> Array<{file, svg}> (both modes).
// ctx = { stats, content, themes, lib } where lib is the scripts/lib/svg.mjs namespace.
// Files starting with "_" are skipped unless named explicitly with --only.
//
// Every output is linted (no JS / external refs / foreignObject, reduced-motion block present)
// and privacy-checked (scripts/lib/privacy.mjs): private repo names from the repo map and the
// denylist (.local/denylist.json or env PROFILE_DENYLIST), case-insensitive. README.md,
// data/content.json and data/stats.json are checked by the same rules. Any failure aborts
// before anything is written.

import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { themes } from './lib/theme.mjs';
import * as lib from './lib/svg.mjs';
import { loadPrivacyRules, privacyHits as hitsOf, maskTerm } from './lib/privacy.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RENDER_DIR = join(ROOT, 'scripts', 'render');
const FILE_RE = /^[a-z0-9][a-z0-9-]*-(dark|light)\.svg$/;

function parseArgs(argv) {
  const opts = { only: [], out: join(ROOT, 'assets') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--only') opts.only.push(...String(argv[++i] ?? '').split(','));
    else if (a.startsWith('--only=')) opts.only.push(...a.slice(7).split(','));
    else if (a === '--out') opts.out = resolve(argv[++i]);
    else if (a.startsWith('--out=')) opts.out = resolve(a.slice(6));
  }
  opts.only = opts.only.map((s) => s.trim().replace(/\.mjs$/, '')).filter(Boolean);
  return opts;
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** Load stats + content and assemble the renderer context. Exits the process on missing input. */
export async function loadContext() {
  const contentPath = join(ROOT, 'data', 'content.json');
  const statsPath = join(ROOT, 'data', 'stats.json');
  if (!existsSync(contentPath)) {
    console.error('render-all: data/content.json is missing. Write the curated copy first (Content phase).');
    process.exit(1);
  }
  if (!existsSync(statsPath)) {
    console.error('render-all: data/stats.json is missing. Run `node scripts/fetch-data.mjs` (or scripts/generate.mjs).');
    process.exit(1);
  }
  const [content, stats] = await Promise.all([readJson(contentPath), readJson(statsPath)]);
  return { stats, content, themes, lib };
}

/** Privacy rules for rendered output (see scripts/lib/privacy.mjs). */
export async function loadDenylist(content) {
  return loadPrivacyRules(ROOT, content);
}

export function privacyHits(text, rules) {
  return hitsOf(text, rules);
}

/** List renderer module names (without .mjs). */
export async function listModules({ only = [] } = {}) {
  if (!existsSync(RENDER_DIR)) return [];
  const all = (await readdir(RENDER_DIR)).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
  if (only.length) {
    const missing = only.filter((n) => !all.includes(n));
    if (missing.length) throw new Error(`no renderer named: ${missing.join(', ')} (have: ${all.join(', ')})`);
    return only;
  }
  return all.filter((n) => !n.startsWith('_')).sort();
}

/** Import a renderer and run it. Returns validated [{file, svg}]. */
export async function renderModule(name, ctx) {
  const mod = await import(pathToFileURL(join(RENDER_DIR, `${name}.mjs`)).href);
  if (typeof mod.default !== 'function') throw new Error(`${name}.mjs has no default export function`);
  const out = await mod.default(ctx);
  if (!Array.isArray(out) || out.length === 0) throw new Error(`${name}.mjs returned no files`);
  for (const o of out) {
    if (!o || typeof o.file !== 'string' || typeof o.svg !== 'string') throw new Error(`${name}.mjs returned an invalid entry`);
    if (!FILE_RE.test(basename(o.file)) || o.file !== basename(o.file)) throw new Error(`${name}.mjs: bad file name "${o.file}" (want <name>-dark.svg / <name>-light.svg)`);
  }
  const modes = new Set(out.map((o) => o.file.match(FILE_RE)[1]));
  if (!modes.has('dark') || !modes.has('light')) throw new Error(`${name}.mjs must return both -dark and -light files`);
  return out;
}

export async function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const ctx = await loadContext();
  const denylist = await loadDenylist(ctx.content);
  const names = await listModules(opts);
  if (!names.length) {
    console.warn('render-all: no renderers found in scripts/render/');
    return;
  }
  const results = [];
  const errors = [];
  const seen = new Map();
  for (const name of names) {
    try {
      for (const o of await renderModule(name, ctx)) {
        if (seen.has(o.file)) throw new Error(`${o.file} is also produced by ${seen.get(o.file)}`);
        seen.set(o.file, name);
        const problems = lib.lintSvg(o.svg);
        const hits = privacyHits(o.svg, denylist);
        if (hits.length) problems.push(`PRIVACY: contains ${hits.length} denied term(s) [${hits.map(maskTerm).join(', ')}]`);
        if (problems.length) errors.push(`${name} -> ${o.file}:\n    - ${problems.join('\n    - ')}`);
        results.push({ name, ...o });
      }
    } catch (e) {
      errors.push(`${name}: ${e.stack || e.message}`);
    }
  }
  // the hand-written and data files are published too: same rules
  for (const rel of ['README.md', 'data/content.json', 'data/stats.json']) {
    const p = join(ROOT, rel);
    if (!existsSync(p)) continue;
    const hits = privacyHits(await readFile(p, 'utf8'), denylist);
    if (hits.length) errors.push(`${rel}:
    - PRIVACY: contains ${hits.length} denied term(s) [${hits.map(maskTerm).join(', ')}]`);
  }
  if (errors.length) {
    console.error(`render-all: ${errors.length} problem(s); nothing written.\n  ${errors.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }
  await mkdir(opts.out, { recursive: true });
  for (const r of results) {
    const path = join(opts.out, r.file);
    const prev = existsSync(path) ? await readFile(path, 'utf8') : null;
    if (prev === r.svg) {
      console.log(`  = ${r.file}`);
      continue;
    }
    await writeFile(path, r.svg, 'utf8');
    console.log(`  ✓ ${r.file}  (${(Buffer.byteLength(r.svg) / 1024).toFixed(1)} KB)`);
  }
  console.log(`render-all: ${results.length} file(s) from ${names.length} renderer(s) -> ${opts.out}`);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  main().catch((e) => {
    console.error(e.stack || e.message);
    process.exit(1);
  });
}
