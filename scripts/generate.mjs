#!/usr/bin/env node
// One-shot build: fetch GitHub data, then render every SVG into assets/.
//
//   node scripts/generate.mjs              fetch-data -> data/stats.json, then render-all -> assets/
//   node scripts/generate.mjs --offline    skip fetching; render from the existing data/stats.json
//
// Any other arguments (--only <name>, --out <dir>) are passed through to render-all.
// Env is the same as fetch-data.mjs: GH_TOKEN | GITHUB_TOKEN, PROFILE_REPOS, PROFILE_LOGIN.

import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main as renderAll } from './render-all.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const offline = argv.includes('--offline');
const renderArgs = argv.filter((a) => a !== '--offline');

if (offline) {
  console.log('generate: --offline, using existing data/stats.json');
} else {
  console.log('generate: fetching GitHub data');
  // fetch-data runs on import and exits on failure, so it gets its own process.
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'fetch-data.mjs')], { cwd: ROOT, stdio: 'inherit', env: process.env });
  if (r.status !== 0) {
    console.error(`generate: fetch-data failed (exit ${r.status ?? r.signal}); assets not rendered.`);
    process.exit(r.status || 1);
  }
}

console.log('generate: rendering assets');
await renderAll(renderArgs);
if (process.exitCode) console.error('generate: render-all reported problems.');
