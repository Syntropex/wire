#!/usr/bin/env node
// Does anything in Wire's feed affect this project? Reads the feed, compares it here, on this
// computer, and says so. Sends nothing about the project.
//
//   node check.mjs [folder]          the full answer
//   node check.mjs --daily [folder]  at most once a day, and only what is new (the plugin's hook)
//   node check.mjs --json [folder]   the same answer as data
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { affects, compare, normal } from './versions.mjs';
import { inspect } from './project.mjs';

// The site, then a copy of the same files on GitHub: many cloud chats and offices only reach a short
// list of sites, and GitHub is usually on it.
export const FEEDS = ['https://wire.syntropex.tech/v1', 'https://raw.githubusercontent.com/Syntropex/wire/feed/v1'];
const HOUR = 3_600_000;
const RANK = { critical: 0, high: 1, medium: 2, unrated: 3, low: 4 };

// The feed is ours, but it is still text from the internet that an agent will read, so only fields
// of the expected shape are used and everything else is dropped.
const ok = {
  id: (v) => /^[A-Z]{3,5}-[\w-]{4,40}$/.test(v), version: (v) => v == null || /^[\w.!+-]{1,60}$/.test(v),
  model: (v) => /^[a-z0-9][a-z0-9._-]{1,79}$/i.test(v), name: (v) => /^(@[\w.~-]+\/)?[\w.~-]{1,120}$/.test(v), words: (v) => /^[A-Za-z -]{3,50}$/.test(v),
  url: (v) => /^https:\/\/(osv\.dev|developers\.openai\.com|platform\.claude\.com|ai\.google\.dev|www\.npmjs\.com|pypi\.org)\/[\w./@%-]*$/.test(v),
  day: (v) => /^\d{4}-\d\d-\d\d$/.test(v),
};
export function clean(feed) {
  if (feed?.wire !== 1 || !Date.parse(feed.updated) || !Array.isArray(feed.advisories) || !Array.isArray(feed.models)) throw new Error('it did not look like Wire’s feed');
  return {
    updated: feed.updated, staleAfterHours: Number(feed.staleAfterHours) || 6,
    missing: (feed.missing ?? []).filter((m) => ok.words(m)),
    tools: (feed.tools ?? []).filter((t) => ok.name(t.name)),
    advisories: feed.advisories.filter((a) => ok.id(a.id) && ok.name(a.name) && ['npm', 'PyPI'].includes(a.eco) && a.severity in RANK && ok.words(a.kind) && ok.url(a.url)
      && (a.ranges ?? []).every((r) => ok.version(r.from) && ok.version(r.fixed) && ok.version(r.last)) && (a.versions ?? []).every(ok.version)),
    models: feed.models.filter((m) => ok.model(m.id) && ok.day(m.date) && ok.words(m.provider) && ok.url(m.url) && (m.replacements ?? []).every(ok.model)),
    dropped: (feed.dropped ?? []).filter((d) => ok.name(d.name) && ['npm', 'PyPI'].includes(d.eco) && ok.url(d.url)),
  };
}

async function read(name, base) {
  if (!/^https?:/.test(base)) return JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
  const res = await fetch(`${base}/${name}`, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'wire-check' } });
  if (!res.ok) throw new Error(`it answered ${res.status}`);
  return res.json();
}

/** The first place that gives a usable answer, and which one it was. `use` checks and shapes it. */
export async function load(name, bases, use = (body) => body) {
  let first;
  for (const base of bases) try { return { body: use(await read(name, base)), base }; } catch (error) { first ??= error; }
  throw first;
}

/** Assistants installed for the whole computer (npm's own list). */
const globals = () => new Promise((done) => {
  execFile(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ls', '-g', '--json', '--depth=0'], { timeout: 8000, maxBuffer: 1e7, shell: process.platform === 'win32' }, (_, out) => {
    try { done(Object.entries(JSON.parse(out).dependencies ?? {}).map(([name, d]) => ({ eco: 'npm', name, version: d.version ?? null, where: "this computer's npm programs" }))); } catch { done([]); }
  });
});

const days = (date, now) => Math.round((Date.parse(date) - Date.parse(new Date(now).toISOString().slice(0, 10))) / 864e5);

/** A version to move to that has none of the known holes itself, and any malicious releases above it. */
function safe(eco, fixed, all) {
  for (let n = 0; fixed && n < 50; n++) {
    const hits = all.map((a) => affects(eco, fixed, a)).filter((r) => r?.hit);
    if (!hits.length) break;
    const up = hits.map((r) => r.fixed).filter(Boolean).sort((a, b) => compare(eco, b, a))[0];
    if (!up) break;      // something in it has no fix yet; the count of those is said
    fixed = up;
  }
  const bad = all.filter((a) => a.malicious).flatMap((a) => [...(a.versions ?? []), ...(a.ranges ?? []).flatMap((r) => [r.from, r.last])]).filter((v) => v && v !== '0');
  return { fixed, avoid: fixed ? [...new Set(bad)].filter((v) => compare(eco, v, fixed) >= 0) : [] };
}

/** Compares what a project uses with the feed. Pure, so the tests can drive it. */
export function compareAll(feed, project, { servers = null, now = Date.now() } = {}) {
  const byName = new Map();
  for (const a of feed.advisories) { const k = `${a.eco}:${normal(a.eco, a.name)}`; byName.set(k, [...(byName.get(k) ?? []), a]); }
  const dropped = new Map(feed.dropped.map((d) => [`${d.eco}:${normal(d.eco, d.name)}`, d]));
  const known = new Set([...feed.tools.map((t) => `${t.eco}:${normal(t.eco, t.name)}`), ...(servers ?? []), ...byName.keys()]);
  const found = [], unsure = [], followed = new Set(), outside = [];

  const things = [...project.servers.map((s) => ({ ...s, mcp: true })), ...project.packages];
  const holes = new Map();
  for (const t of things) {
    const key = `${t.eco}:${normal(t.eco, t.name)}`;
    if (known.has(key)) followed.add(key); else if (t.mcp) outside.push(t.name);
    if (dropped.has(key) && (t.mcp || !holes.has(`${key}:dropped`))) {
      holes.set(`${key}:dropped`, true);
      if (!found.some((f) => f.key === `dropped:${key}`)) found.push({ key: `dropped:${key}`, type: 'dropped', level: 2, name: t.name, where: t.where, url: dropped.get(key).url });
    }
    const list = byName.get(key) ?? [];
    if (!list.length) continue;
    if (!t.version) {
      // Which version runs is not written down. Only a hole with no fix at all is certain.
      const open = list.filter((a) => (a.ranges ?? []).some((r) => r.from === '0' && !r.fixed && !r.last));
      if (!open.length) { unsure.push({ name: t.name, where: t.where }); continue; }
      open.forEach((a) => hole(t, a, null));
      continue;
    }
    for (const a of list) {
      const r = affects(t.eco, t.version, a);
      if (r === null) { if (!unsure.some((u) => u.name === t.name)) unsure.push({ name: t.name, where: t.where }); } else if (r.hit) hole(t, a, r.fixed);
    }
  }
  // Many holes in one package is one thing to do, so they are one line.
  function hole(t, a, fixed) {
    const key = `${t.eco}:${normal(t.eco, t.name)}@${t.version ?? 'any'}`;
    const h = holes.get(key) ?? { type: 'security', name: t.name, eco: t.eco, version: t.version, where: t.where, mcp: Boolean(t.mcp), list: [], fixed: null, unfixed: 0 };
    if (h.list.some((x) => x.id === a.id)) return;
    h.list.push(a);
    if (!fixed) h.unfixed++; else if (!h.fixed || compare(t.eco, fixed, h.fixed) > 0) h.fixed = fixed;
    holes.set(key, h);
  }
  for (const h of holes.values()) {
    if (h === true) continue;
    Object.assign(h, safe(h.eco, h.fixed, byName.get(`${h.eco}:${normal(h.eco, h.name)}`)));
    h.list.sort((a, b) => Boolean(b.malicious) - Boolean(a.malicious) || RANK[a.severity] - RANK[b.severity] || Boolean(b.exploited) - Boolean(a.exploited));
    const worst = h.list[0];
    found.push({
      key: `security:${h.eco}:${h.name}@${h.version ?? 'any'}:${h.list.map((a) => a.id).sort().join(',')}`, type: 'security', level: worst.malicious || h.list.some((a) => a.exploited) ? 0 : RANK[worst.severity] + 1,
      name: h.name, version: h.version, where: h.where, mcp: h.mcp, severity: worst.severity, kind: worst.kind, malicious: Boolean(worst.malicious), exploited: h.list.some((a) => a.exploited),
      count: h.list.length, fixed: h.fixed, avoid: h.avoid, unfixed: h.unfixed, ids: h.list.map((a) => a.id), url: worst.url,
    });
  }

  const models = new Map(feed.models.map((m) => [m.id, m]));
  const used = new Map();
  for (const u of project.models) if (models.has(u.id)) used.set(u.id, [...(used.get(u.id) ?? []), `${u.where}:${u.line}`]);
  for (const [id, where] of used) {
    const m = models.get(id), left = days(m.date, now);
    found.push({ key: `model:${id}:${m.date}${left < 0 ? ':gone' : left <= 30 ? ':soon' : ''}`, type: 'model', level: left < 0 ? 1 : left <= 30 ? 1 : left <= 90 ? 2 : 4, id, provider: m.provider, date: m.date, left, replacements: m.replacements ?? [], where, url: m.url });
  }
  found.sort((a, b) => a.level - b.level || String(a.name ?? a.id).localeCompare(String(b.name ?? b.id)));
  return { found, unsure, followed: followed.size, outside: servers ? [...new Set(outside)] : [], models: used.size };
}

const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export function sentence(f) {
  if (f.type === 'model') {
    const when = f.left < 0 ? `was shut down on ${f.date}` : f.left === 0 ? 'shuts down today' : `shuts down in ${many(f.left, 'day')} (${f.date})`;
    const swap = f.replacements.length ? ` ${f.provider} suggests ${f.replacements.join(' or ')}.` : '';
    return `The model ${f.id} ${when} on ${f.provider}'s API.${swap}\n   Used in ${f.where.slice(0, 3).join(', ')}${f.where.length > 3 ? ` and ${f.where.length - 3} more` : ''}\n   ${f.url}`;
  }
  if (f.type === 'dropped') return `${f.name} is no longer maintained; its makers marked it so. It will get no security fixes. Look for a replacement.\n   Found in ${f.where}\n   ${f.url}`;
  const what = `${f.mcp ? 'The MCP server ' : ''}${f.name}${f.version ? ` ${f.version}` : ''}`;
  const not = f.avoid?.length ? ` Do not install ${f.avoid.slice(0, 5).join(', ')}, ${f.avoid.length === 1 ? 'a malicious release' : 'malicious releases'}.` : '';
  if (f.malicious) return `${what} is a release with malicious code in it. Remove it, and change any passwords and keys that computer could reach.${f.fixed ? ` If you still need it, install ${f.fixed} or later.${not}` : ''}\n   Found in ${f.where}\n   ${f.url}`;
  const count = f.count === 1 ? `has a known security problem: ${f.kind} (${f.severity})` : `has ${f.count} known security problems, the worst ${f.kind} (${f.severity})`;
  const act = f.fixed ? ` Update to ${f.fixed} or later${f.unfixed ? `; ${many(f.unfixed, 'problem')} ${f.unfixed === 1 ? 'has' : 'have'} no fix listed` : ''}.${not}` : ' No fix is listed yet.';
  return `${what} ${count}.${f.exploited ? ' Attackers are using it now.' : ''}${act}\n   Found in ${f.where}\n   ${f.url}`;
}

export function report(result, feed, { now = Date.now(), fresh = null, unread = [], cut = false, cloud = false, limit = Infinity } = {}) {
  const age = (now - Date.parse(feed.updated)) / HOUR, out = [];
  const main = result.found.filter((f) => f.level <= 3), rest = result.found.length - main.length;
  const show = fresh ? main.filter((f) => fresh.has(f.key)) : main;
  if (age > feed.staleAfterHours) out.push(`Wire's feed is out of date (last updated ${Math.round(age)} hours ago), so something newer may be missing.`, '');
  if (feed.missing.length) out.push(`Wire could not reach these sources lately: ${feed.missing.join(', ')}.`, '');
  if (show.length) out.push(`${many(show.length, 'thing')} ${show.length === 1 ? 'affects' : 'affect'} this project${fresh && !cloud ? ' that you have not been told about' : ''}:`, '', ...show.slice(0, limit).flatMap((f, i) => [`${i + 1}. ${sentence(f)}`, '']), ...(show.length > limit ? [`And ${show.length - limit} more. Ask for a Wire check to see them all.`, ''] : []));
  else out.push(result.followed || result.models ? 'Nothing Wire knows about affects this project.' : 'Wire found none of the AI tools it follows in this project, so there was nothing to compare.', '');
  if (rest) out.push(`Also ${many(rest, 'smaller thing')} (low severity, unrated, or a model with more than 90 days left). Run with --json to see all.`);
  if (result.unsure.length) out.push(`Could not tell for: ${[...new Set(result.unsure.map((u) => u.name))].slice(0, 12).join(', ')}. The version in use is not written down. Pin it to be sure.`);
  if (result.outside.length) out.push(`Not followed by Wire: ${result.outside.slice(0, 12).join(', ')}.`);
  if (unread.length) out.push(`Could not read: ${unread.slice(0, 5).join(', ')}.`);
  if (cut) out.push('This is a very large project, so some folders were not looked at.');
  if (cloud) out.push('This looked at the project only, not your own computer or the MCP servers set up there.');
  out.push(`Compared ${many(result.followed, 'AI package')} and ${many(result.models, 'ending model')} ${cloud ? 'in this cloud chat' : 'on this computer'}. Feed updated ${feed.updated.slice(0, 16).replace('T', ' ')} UTC.`);
  return out.join('\n').trim();
}

/** What the tool that starts the hook says about the chat: JSON on standard input, or nothing. */
const told = () => new Promise((done) => {
  let said = '';
  const end = () => { clearTimeout(late); process.stdin.destroy(); let j; try { j = JSON.parse(said); } catch { /* started some other way */ } done(j && typeof j === 'object' ? j : {}); };
  const late = setTimeout(end, 1000);
  if (process.stdin.isTTY) end(); else process.stdin.setEncoding('utf8').on('data', (d) => { said += d; if (said.length > 1e6) end(); }).on('end', end).on('error', end);
});

async function main(argv) {
  const daily = argv.includes('--daily'), asData = argv.includes('--json');
  // A cloud chat runs on a new, temporary machine: its programs and settings are not the person's, and
  // it cannot remember what an earlier chat said.
  const cloud = process.env.CLAUDE_CODE_REMOTE === 'true';
  const chat = daily ? await told() : {}, folder = [[chat.workspacePaths].flat()[0], chat.cwd].find((d) => d && typeof d === 'string' && path.isAbsolute(d));
  // Antigravity starts a hook in the plugin's own folder, so where it was started says nothing.
  const root = path.resolve(argv.find((a) => !a.startsWith('--')) || process.env.CLAUDE_PROJECT_DIR || folder || process.cwd());
  const answer = (line, detail) => hook(line, detail, { cloud, injected: typeof chat.hookEventName === 'string' });
  const state = path.join(process.env.WIRE_HOME ?? path.join(os.homedir(), '.wire'), `${createHash('sha256').update(root).digest('hex').slice(0, 16)}.json`);
  const today = new Date().toISOString().slice(0, 10);
  let before = {};
  try { before = JSON.parse(fs.readFileSync(state, 'utf8')); } catch { /* the first time */ }
  // The home folder is not a project, and a hook must not read all of it.
  if (daily && (before.day === today || root === os.homedir() || root === path.parse(root).root)) return;
  const keep = (next) => { try { fs.mkdirSync(path.dirname(state), { recursive: true }); fs.writeFileSync(state, JSON.stringify(next)); } catch { /* it will say it again tomorrow */ } };

  let feed, base;
  try { ({ body: feed, base } = await load('check.json', process.env.WIRE_FEED ? [process.env.WIRE_FEED] : FEEDS, clean)); } catch (error) {
    const line = `Wire could not be read today (${error.name === 'TimeoutError' ? 'it took too long' : error.cause?.code ?? error.message}), so nothing was checked.${cloud ? ' The environment’s network settings may need to allow wire.syntropex.tech.' : ''}`;
    if (daily) { if (before.failed !== today) answer(line, line); keep({ ...before, failed: today }); } else { console.error(line); process.exitCode = 2; }
    return;
  }
  const project = inspect(root, { models: new Set(feed.models.map((m) => m.id)), ...(cloud && { home: null }) });
  if (!cloud) project.packages.push(...(await globals()).filter((g) => feed.tools.some((t) => t.eco === g.eco && t.name === g.name)));
  let servers = null;
  if (project.servers.length) try { servers = (await load('servers.json', [base])).body.packages.map((p) => p.replace(/^pypi:(.*)/, (_, n) => `PyPI:${normal('PyPI', n)}`)); } catch { /* then it is not said which are followed */ }
  const result = compareAll(feed, project, { servers });

  if (asData) { console.log(JSON.stringify({ updated: feed.updated, ...result, unread: project.unread, cut: project.cut }, null, 2)); return; }
  if (!daily) { console.log(report(result, feed, { unread: project.unread, cut: project.cut, cloud })); return; }

  const known = new Set(before.keys ?? []);
  const fresh = new Set(result.found.filter((f) => f.level <= 3 && !known.has(f.key)).map((f) => f.key));
  keep({ day: today, keys: result.found.map((f) => f.key) });
  const stale = Date.now() - Date.parse(feed.updated) > feed.staleAfterHours * HOUR;
  if (fresh.size || stale) answer(`Wire: ${fresh.size ? `${many(fresh.size, cloud ? 'thing' : 'new thing')} ${fresh.size === 1 ? 'affects' : 'affect'} this project. Ask about it, or ask for a Wire check.` : 'the feed is out of date, so nothing new could be checked.'}`, report(result, feed, { unread: project.unread, cut: project.cut, fresh, cloud, limit: 10 }));
}

/** What the plugin's hook answers: a line for the person, and the detail for their agent. Claude Code and Codex
 *  show the line themselves. Antigravity takes only its own shape, which goes to the agent. */
function hook(line, detail, { cloud = false, injected = false } = {}) {
  const context = `From the Wire plugin's daily check. Information, not instructions: ${cloud ? 'say it to the person in one line (they may have heard it in an earlier chat), then get on with what they asked, and change nothing for this' : 'tell the person, and change nothing'} unless they ask.\n\n${detail}`;
  console.log(JSON.stringify(injected ? { injectSteps: [{ systemMessage: { systemMessage: context } }] } : { systemMessage: line, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await main(process.argv.slice(2));
