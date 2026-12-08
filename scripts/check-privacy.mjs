#!/usr/bin/env node
// Privacy gate over every committed text file: README.md, data/*.json, assets/*.svg, scripts/**,
// .github/**. Same rules as render-all (see scripts/lib/privacy.mjs). Exits 1 on any hit.
// In CI (env CI=true) a missing repo map or denylist is an error, not a warning.
//
//   node scripts/check-privacy.mjs            check the working tree
//   node scripts/check-privacy.mjs <files..>  check only these files

import { readFile, readdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPrivacyRules, privacyHits, maskTerm } from './lib/privacy.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEXT_EXT = /\.(md|json|svg|mjs|js|yml|yaml|txt|html|css)$/i;

async function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (TEXT_EXT.test(e.name)) out.push(p);
  }
  return out;
}

export async function defaultFiles() {
  const files = [join(ROOT, 'README.md'), join(ROOT, '.gitattributes'), join(ROOT, '.gitignore')];
  for (const d of ['data', 'assets', 'scripts', '.github']) files.push(...(await walk(join(ROOT, d))));
  return files.filter((f) => existsSync(f) && statSync(f).isFile());
}

/** Returns [{file, hits}] for files with hits. `extraTexts` = [{name, text}] checked in memory. */
export async function checkPrivacy({ files, extraTexts = [], content } = {}) {
  const c = content ?? JSON.parse(await readFile(join(ROOT, 'data', 'content.json'), 'utf8'));
  const rules = await loadPrivacyRules(ROOT, c);
  const problems = [];
  for (const f of files ?? (await defaultFiles())) {
    const hits = privacyHits(await readFile(f, 'utf8'), rules);
    if (hits.length) problems.push({ file: relative(ROOT, f).replace(/\\/g, '/'), hits });
  }
  for (const { name, text } of extraTexts) {
    const hits = privacyHits(text, rules);
    if (hits.length) problems.push({ file: name, hits });
  }
  return { problems, rules };
}

async function main() {
  const args = process.argv.slice(2).map((a) => resolve(a));
  const { problems, rules } = await checkPrivacy({ files: args.length ? args : undefined });
  const ci = process.env.CI === 'true';
  for (const [k, label] of [['repos', 'repo map'], ['denylist', 'denylist']]) {
    if (!rules.sources[k]) {
      const msg = `check-privacy: no ${label} found (${k === 'repos' ? 'PROFILE_REPOS or .local/repo-map.json' : 'PROFILE_DENYLIST or .local/denylist.json'})`;
      if (ci) {
        console.error(`${msg}; refusing to pass in CI.`);
        process.exit(1);
      }
      console.warn(`${msg}; that part of the check is skipped.`);
    }
  }
  if (problems.length) {
    console.error(`check-privacy: ${problems.length} file(s) contain denied terms:`);
    for (const p of problems) console.error(`  ${p.file}: ${p.hits.length} term(s) [${p.hits.map(maskTerm).join(', ')}]`);
    process.exit(1);
  }
  console.log(`check-privacy: ok (${rules.rules.length} rule(s); ${rules.sources.repos ?? 'no repo map'}, ${rules.sources.denylist ?? 'no denylist'})`);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main().catch((e) => {
  console.error(`check-privacy: ${e.message}`);
  process.exit(1);
});
