#!/usr/bin/env node
// Fetches GitHub activity for the profile and writes data/stats.json.
// Dependency-free (Node >= 18, built-in fetch). Public output references project CODES only.
//
// Env:
//   GH_TOKEN | GITHUB_TOKEN   token (falls back to `gh auth token` locally)
//   PROFILE_REPOS             JSON {"CODE":"repo" | "owner/repo"} (falls back to .local/repo-map.json)
//   PROFILE_LOGIN             GitHub login (default "EsKoling")

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'data/stats.json');
const LOGIN = process.env.PROFILE_LOGIN || 'EsKoling';
const CODE_ORDER = ['OPS', 'HRIS', 'TRADE', 'ITSM', 'TERM', 'QUANT'];
const WEEKS = 16;
const WIB_OFFSET_MS = 7 * 3600 * 1000; // Asia/Jakarta, UTC+7, no DST
const DAY_MS = 86400000;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// ---------- log redaction ----------
// Actions logs of a public profile repo are public. GitHub masks the PROFILE_REPOS secret only as
// one whole string, so every message is scrubbed of each mapped repo name (and owner/name) first.
let REDACT = [];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function setRedactions(map) {
  const pairs = [];
  for (const [code, repo] of Object.entries(map ?? {})) {
    const c = String(code);
    const v = String(repo ?? '').trim();
    if (v.length < 2) continue;
    pairs.push([v, c]);
    if (v.includes('/')) pairs.push([v.split('/').pop(), c]);
  }
  // longest first so "owner/name" is replaced before "name"
  REDACT = pairs
    .filter(([v, c]) => v && v !== c)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([v, c]) => [new RegExp(escRe(v), 'gi'), `<${/^[A-Z0-9]+$/.test(c) ? c : 'redacted'}>`]);
}
const scrub = (msg) => REDACT.reduce((m, [re, to]) => m.replace(re, to), String(msg ?? ''));

function fail(msg) {
  console.error(scrub(`fetch-data: ${msg}`));
  process.exit(1);
}
const warn = (msg) => console.warn(scrub(msg));
const log = (msg) => console.log(scrub(msg));

// ---------- config ----------
function getToken() {
  const env = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (env) return env.trim();
  try {
    const t = execSync('gh auth token', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (t) return t;
  } catch {}
  fail('no token. Set GH_TOKEN or GITHUB_TOKEN, or log in with `gh auth login`.');
}

function getRepoMap() {
  let raw = process.env.PROFILE_REPOS;
  let source = 'env PROFILE_REPOS';
  if (!raw) {
    const file = resolve(ROOT, '.local/repo-map.json');
    if (!existsSync(file)) {
      fail('no repo map. Set env PROFILE_REPOS to JSON {"CODE":"repo"} or create .local/repo-map.json (gitignored).');
    }
    raw = readFileSync(file, 'utf8');
    source = '.local/repo-map.json';
  }
  let map;
  try {
    map = JSON.parse(raw);
  } catch {
    // never echo the parser message: V8 quotes the input (the private repo names) in it
    fail(`repo map from ${source} is not valid JSON.`);
  }
  if (map && typeof map === 'object') setRedactions(map);
  if (!map || typeof map !== 'object' || !Object.keys(map).length) fail(`repo map from ${source} is empty.`);
  for (const [code, repo] of Object.entries(map)) {
    if (!/^[A-Z0-9]+$/.test(code)) fail('repo map has a key that is not an upper-case project code.');
    if (typeof repo !== 'string' || !repo.trim()) fail(`repo map entry for ${code} must be a repo name string.`);
  }
  return map;
}

// ---------- dates (all day math in WIB) ----------
const wibDate = (d) => new Date(new Date(d).getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10);
const mondayOf = (ymd) => {
  const dow = new Date(ymd + 'T00:00:00Z').getUTCDay(); // 0=Sun
  return addDays(ymd, -((dow + 6) % 7));
};
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY_MS);

function syncLabel(now) {
  const w = new Date(now.getTime() + WIB_OFFSET_MS);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(w.getUTCDate())} ${MONTHS[w.getUTCMonth()]} ${w.getUTCFullYear()} ${p(w.getUTCHours())}:${p(w.getUTCMinutes())} WIB`;
}

// ---------- GraphQL ----------
const TOKEN = getToken();
const MAX_ATTEMPTS = 3;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * POST a GraphQL query. Retries network errors, 5xx and rate limits (429, or 403 with
 * Retry-After / x-ratelimit-remaining: 0) with exponential backoff; 30s timeout per request.
 * allowNotFound: when every error is NOT_FOUND, return the (partial) data so the caller can
 * report it by project code instead of printing GitHub's message (which names the repo).
 */
async function gql(query, variables = {}, { allowNotFound = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          Authorization: `bearer ${TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'profile-readme-generator',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30000),
      });
    } catch (e) {
      if (attempt < MAX_ATTEMPTS) {
        await wait(1000 * 2 ** attempt);
        continue;
      }
      fail(`network error talking to GitHub: ${e.name === 'TimeoutError' ? 'request timed out' : e.message}`);
    }
    const retryAfter = res.headers.get('retry-after');
    const limited = res.status === 429 || (res.status === 403 && (retryAfter || res.headers.get('x-ratelimit-remaining') === '0'));
    if (limited && attempt < MAX_ATTEMPTS) {
      const s = Math.min(120, Number(retryAfter) || 30);
      warn(`  rate limited (HTTP ${res.status}); retrying in ${s}s`);
      await wait(s * 1000);
      continue;
    }
    if (res.status >= 500 && attempt < MAX_ATTEMPTS) {
      await wait(1000 * 2 ** attempt);
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) fail(`GitHub GraphQL HTTP ${res.status}: ${body.message || res.statusText}`);
    if (body.errors?.length) {
      if (allowNotFound && body.errors.every((e) => e.type === 'NOT_FOUND')) return body.data ?? {};
      fail(`GitHub GraphQL error: ${body.errors.map((e) => e.message).join('; ')}`);
    }
    return body.data;
  }
}

// ---------- contributions ----------
async function fetchCalendar(login, joinedYmd, now) {
  const viewer = await gql('query { viewer { login } }');
  const isSelf = viewer.viewer.login.toLowerCase() === login.toLowerCase();
  const field = `contributionsCollection(from: $from, to: $to) {
      restrictedContributionsCount
      totalCommitContributions totalIssueContributions totalPullRequestContributions
      totalPullRequestReviewContributions totalRepositoryContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }`;
  const q = isSelf
    ? `query($from: DateTime!, $to: DateTime!) { viewer { ${field} } }`
    : `query($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) { ${field} } }`;

  const start = mondayOf(joinedYmd);
  const counts = new Map();
  let reportedTotal = 0;
  let restricted = 0;
  let visible = 0;
  // GitHub buckets calendar days in the profile's zone (WIB here); a window capped at `now` would
  // end on the previous UTC date at the 06:00 WIB run and drop today's early commits. Cap at the
  // end of today's date instead (a future `to` is accepted).
  const end = new Date(wibDate(now) + 'T23:59:59Z');
  let from = new Date(start + 'T00:00:00Z');
  while (from < end) {
    let to = new Date(from);
    to.setUTCFullYear(to.getUTCFullYear() + 1);
    to = new Date(to.getTime() - 1000);
    if (to > end) to = end;
    const data = await gql(q, { login, from: from.toISOString(), to: to.toISOString() });
    const cc = (isSelf ? data.viewer : data.user)?.contributionsCollection;
    if (!cc) fail(`could not read contributions for ${login}.`);
    reportedTotal += cc.contributionCalendar.totalContributions;
    restricted += cc.restrictedContributionsCount;
    visible +=
      cc.totalCommitContributions + cc.totalIssueContributions + cc.totalPullRequestContributions +
      cc.totalPullRequestReviewContributions + cc.totalRepositoryContributions;
    for (const w of cc.contributionCalendar.weeks)
      for (const d of w.contributionDays) counts.set(d.date, (counts.get(d.date) || 0) + d.contributionCount);
    from = new Date(to.getTime() + 1000);
  }

  const today = wibDate(now);
  const calendar = [];
  for (let d = start; d <= today; d = addDays(d, 1)) calendar.push({ date: d, count: counts.get(d) || 0 });
  return { calendar, reportedTotal, restricted, visible, isSelf };
}

function streaks(calendar, today) {
  let longest = 0;
  let run = 0;
  for (const { count } of calendar) {
    run = count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const byDate = new Map(calendar.map((d) => [d.date, d.count]));
  let cursor = (byDate.get(today) || 0) > 0 ? today : addDays(today, -1);
  let current = 0;
  while ((byDate.get(cursor) || 0) > 0) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

// ---------- repositories ----------
const REPO_Q = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    createdAt
    isPrivate
    languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
    defaultBranchRef {
      target {
        ... on Commit {
          history(first: 100, after: $after) {
            totalCount
            pageInfo { hasNextPage endCursor }
            nodes { committedDate author { name email user { login } } }
          }
        }
      }
    }
  }
}`;

// Scheduled/bot commits (e.g. a GitHub Actions data refresh) are not authored work; exclude them.
function isAutomated(author) {
  const email = (author?.email || '').toLowerCase();
  const name = (author?.name || '').toLowerCase();
  const login = (author?.user?.login || '').toLowerCase();
  return (
    /\[bot\]/.test(email + name + login) ||
    email === 'actions@users.noreply.github.com' ||
    email === 'action@github.com' ||
    email.startsWith('github-actions') ||
    login === 'github-actions'
  );
}

async function fetchProject(code, repoRef, login, today) {
  const [owner, name] = repoRef.includes('/') ? repoRef.split('/') : [login, repoRef];
  const dates = [];
  let after = null;
  let meta = null;
  let total = 0;
  let automated = 0;
  for (let page = 0; page < 100; page++) {
    const data = await gql(REPO_Q, { owner, name, after }, { allowNotFound: true });
    const repo = data?.repository;
    if (!repo) fail(`project ${code}: repository not found or token lacks access.`);
    const hist = repo.defaultBranchRef?.target?.history;
    if (!meta) meta = repo;
    if (!hist) break; // empty repo
    total = hist.totalCount;
    for (const n of hist.nodes) {
      if (isAutomated(n.author)) automated++;
      else dates.push(wibDate(n.committedDate));
    }
    if (!hist.pageInfo.hasNextPage) break;
    after = hist.pageInfo.endCursor;
  }
  dates.sort();
  if (dates.length + automated !== total)
    fail(`project ${code}: paginated ${dates.length + automated} commits but history reports ${total}.`);

  const thisMonday = mondayOf(today);
  const firstMonday = addDays(thisMonday, -7 * (WEEKS - 1));
  const weekly = new Array(WEEKS).fill(0);
  for (const d of dates) {
    if (d < firstMonday || d > today) continue;
    const idx = Math.floor(dayDiff(firstMonday, d) / 7);
    if (idx >= 0 && idx < WEEKS) weekly[idx]++;
  }

  return {
    isPrivate: meta.isPrivate,
    stats: {
      commits: dates.length,
      automatedCommits: automated,
      createdAt: wibDate(meta.createdAt),
      firstCommit: dates[0] || null,
      lastCommit: dates[dates.length - 1] || null,
      weekly,
      languages: meta.languages.edges.slice(0, 4).map((e) => e.node.name),
    },
  };
}

// ---------- main ----------
async function main() {
  const repoMap = getRepoMap();
  const now = new Date();
  const today = wibDate(now);

  const userData = await gql('query($login: String!) { user(login: $login) { login createdAt } }', { login: LOGIN });
  if (!userData?.user) fail(`GitHub user "${LOGIN}" not found.`);
  const joined = wibDate(userData.user.createdAt);

  const { calendar, reportedTotal, restricted, visible, isSelf } = await fetchCalendar(LOGIN, joined, now);

  const codes = [...CODE_ORDER.filter((c) => c in repoMap), ...Object.keys(repoMap).filter((c) => !CODE_ORDER.includes(c))];
  const projects = {};
  let commits = 0;
  let privateCommits = 0;
  for (const code of codes) {
    const { isPrivate, stats } = await fetchProject(code, repoMap[code], LOGIN, today);
    projects[code] = stats;
    commits += stats.commits;
    if (isPrivate) privateCommits += stats.commits;
  }

  const contributions = calendar.reduce((s, d) => s + d.count, 0);
  const { current, longest } = streaks(calendar, today);
  const stats = {
    generatedAt: now.toISOString(),
    syncLabel: syncLabel(now),
    login: userData.user.login,
    joined,
    totals: {
      contributions,
      commits,
      activeDays: calendar.filter((d) => d.count > 0).length,
      currentStreak: current,
      longestStreak: longest,
      projects: codes.length,
      privateShare: commits ? Math.round((privateCommits / commits) * 1000) / 1000 : 0,
    },
    calendar,
    projects,
  };

  // Privacy guard: no repo names may leak into the public file.
  const serialized = JSON.stringify(stats, null, 2) + '\n';
  const haystack = serialized.toLowerCase();
  for (const [code, repoRef] of Object.entries(repoMap)) {
    if (haystack.includes(repoRef.split('/').pop().toLowerCase()))
      fail(`privacy guard: output would contain the repository name mapped to ${code}; refusing to write.`);
  }

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, serialized);

  // Summary
  log(`stats.json written (${stats.syncLabel})`);
  log(
    `  calendar ${calendar[0].date}..${today}  contributions=${contributions} (GitHub total ${reportedTotal}: ${visible} itemised + ${restricted} private counted anonymously${isSelf ? ', owner token' : ''})`,
  );
  // The calendar counts private work anonymously (restrictedContributionsCount) when the profile setting
  // "Include private contributions" is on. If it is off, private work is missing entirely.
  if (reportedTotal < visible)
    warn('  warning: calendar total is below itemised contributions; check the token scope.');
  if (restricted === 0 && stats.totals.privateShare > 0)
    warn('  warning: no private contributions in the calendar; enable "Include private contributions" on the profile or use a token with repo scope.');
  if (contributions !== reportedTotal)
    warn(`  note: calendar sum differs from GitHub total by ${reportedTotal - contributions} (days before the joined week or after today).`);
  log(
    `  commits=${commits} activeDays=${stats.totals.activeDays} streak=${current}/${longest} privateShare=${stats.totals.privateShare}`,
  );
  for (const [code, p] of Object.entries(projects))
    log(`  ${code.padEnd(6)} ${String(p.commits).padStart(4)}  ${p.firstCommit}..${p.lastCommit}  [${p.weekly.join(',')}]  ${p.languages.join(', ')}`);
}

main().catch((e) => fail(e?.stack || e?.message || e));
