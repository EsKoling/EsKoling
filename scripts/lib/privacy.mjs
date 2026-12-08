// Privacy rules shared by render-all (rendered SVGs) and check-privacy (every committed text file).
//
// Two kinds of denied strings:
//   - private repo names from the repo map (env PROFILE_REPOS or .local/repo-map.json):
//     case-insensitive substring, public projects excluded
//   - extra terms (env PROFILE_DENYLIST or .local/denylist.json, a JSON array): case-insensitive
//     whole word in any letter case; "start" or "accurately" do not match a shorter term
// The contact email and LinkedIn URL from content.json are the one allowed place for the owner's
// name; they are blanked out before matching.
// Error messages never echo parser output or a full term: both can carry the private names.

import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function readJsonSafe(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** Load {rules, allow, sources}. rules: [{term, re}], allow: strings to blank out before matching. */
export async function loadPrivacyRules(root, content) {
  const sources = { repos: null, denylist: null };
  let repoMap = {};
  try {
    if (process.env.PROFILE_REPOS) {
      repoMap = JSON.parse(process.env.PROFILE_REPOS);
      sources.repos = 'env PROFILE_REPOS';
    } else if (existsSync(join(root, '.local', 'repo-map.json'))) {
      repoMap = await readJsonSafe(join(root, '.local', 'repo-map.json'));
      sources.repos = '.local/repo-map.json';
    }
  } catch {
    throw new Error('privacy: the repo map is not valid JSON');
  }
  let extra = [];
  try {
    if (process.env.PROFILE_DENYLIST) {
      extra = JSON.parse(process.env.PROFILE_DENYLIST);
      sources.denylist = 'env PROFILE_DENYLIST';
    } else if (existsSync(join(root, '.local', 'denylist.json'))) {
      extra = await readJsonSafe(join(root, '.local', 'denylist.json'));
      sources.denylist = '.local/denylist.json';
    }
  } catch {
    throw new Error('privacy: the denylist is not valid JSON');
  }
  if (!Array.isArray(extra)) throw new Error('privacy: the denylist must be a JSON array of strings');

  const publicCodes = new Set((content?.projects ?? []).filter((p) => p.public).map((p) => p.code));
  const repos = Object.entries(repoMap ?? {})
    .filter(([code]) => !publicCodes.has(code))
    .flatMap(([, repo]) => {
      const r = String(repo ?? '').trim();
      return r.includes('/') ? [r, r.split('/').pop()] : [r];
    })
    .filter((r) => r.length >= 2);
  const rules = [
    ...[...new Set(repos)].map((r) => ({ term: r, re: new RegExp(escRe(r), 'i') })),
    ...extra
      .map((w) => String(w ?? '').trim())
      .filter(Boolean)
      .map((w) => ({ term: w, re: new RegExp(`(^|[^\\p{L}\\p{N}])${escRe(w)}(?![\\p{L}\\p{N}])`, 'iu') })),
  ];

  const c = content?.contact ?? {};
  const allow = [c.email, c.linkedin, c.email && `mailto:${c.email}`]
    .filter(Boolean)
    .map(String);
  const li = String(c.linkedin ?? '').match(/linkedin\.com(\/in\/[^/?#]+)/i);
  if (li) allow.push(li[1], li[1].slice(4)); // "/in/<slug>" as shown on the button, and the slug
  allow.sort((a, b) => b.length - a.length);
  return { rules, allow, sources };
}

/** Terms from `rules` found in `text` after the allowed contact strings are blanked. */
export function privacyHits(text, { rules, allow = [] }) {
  let s = String(text ?? '');
  for (const a of allow) s = s.replace(new RegExp(escRe(a), 'gi'), ' ');
  return rules.filter(({ re }) => re.test(s)).map(({ term }) => term);
}

/** A hit, masked for logs: first two characters only. */
export const maskTerm = (t) => (t.length > 3 ? `${t.slice(0, 2)}…` : '…');
