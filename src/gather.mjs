// Reads every source and writes what it learned to data/. A source that fails keeps its last good
// data and is marked, so one bad day somewhere never empties the feed.
import fs from 'node:fs';
import { registry } from './sources/registry.mjs';
import { advisories, exploited } from './sources/advisories.mjs';
import { providers } from './sources/shutdowns.mjs';
import { releases } from './sources/releases.mjs';
import { papers } from './sources/papers.mjs';
import { hackerNews, bluesky, mastodon, stories, settle } from './sources/talk.mjs';

const DIR = process.env.WIRE_DATA ?? 'data';
const read = (name, otherwise) => { try { return JSON.parse(fs.readFileSync(`${DIR}/${name}.json`, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return otherwise; throw e; } };
const write = (name, value) => fs.writeFileSync(`${DIR}/${name}.json`, `${JSON.stringify(value, null, 1)}\n`);

const tools = read('tools');
const status = read('status', { sources: {} });
const now = new Date().toISOString();

async function source(name, work, otherwise) {
  const started = Date.now();
  try {
    const value = await work();
    status.sources[name] = { ok: true, last: now };
    console.log(`ok      ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    return value;
  } catch (error) {
    status.sources[name] = { ok: false, last: status.sources[name]?.last ?? null };
    console.log(`FAILED  ${name}: ${error.message}`);
    return otherwise;
  }
}

const listed = read('registry', null), kept = read('advisories', { cache: {}, list: [] }), was = read('shutdowns', {}), had = read('releases', {});
const [servers, cves, news, reading, ...rest] = await Promise.all([
  source('MCP registry', () => registry(listed), listed ?? { packages: [] }),
  source('CISA', exploited, null),
  source('npm and PyPI', () => releases(tools, had), had),
  source('Hugging Face papers', () => papers(read('papers', [])), read('papers', [])),
  source('Hacker News', () => hackerNews(tools), []),
  source('Bluesky', () => bluesky(tools), []),
  source('Mastodon', () => mastodon(tools), []),
  ...providers.map((p) => source(`${p.provider} models`, () => p.read(was[p.provider]), was[p.provider] ?? [])),
]);
const posts = rest.slice(0, 3).flat(), shut = Object.fromEntries(providers.map((p, i) => [p.provider, rest[3 + i]]));

// When a shutdown was first seen here is when it became news.
for (const [provider, list] of Object.entries(shut)) for (const m of list) m.seen ??= was[provider]?.find((o) => o.id === m.id && o.date === m.date)?.seen ?? now;

const own = tools.flatMap((t) => [...t.npm.map((n) => `npm:${n}`), ...t.pypi.map((n) => `pypi:${n}`)]);
const found = await source('OSV', async () => {
  const next = await advisories([...new Set([...own, ...servers.packages])], kept.cache);
  if (next.list.length < kept.list.length / 2) throw new Error('OSV answered with far fewer advisories than before');
  return next;
}, kept);
const hot = new Set(cves ?? read('exploited', []));
found.list = found.list.map((a) => ({ ...a, exploited: a.aliases.some((id) => hot.has(id)) }));

write('registry', servers);
if (cves) write('exploited', cves);
write('advisories', found);
write('shutdowns', shut);
write('releases', news);
write('papers', reading);
write('talk', settle(stories(posts, read('talk', [])), { advisories: found.list, releases: news, tools }));
write('status', { updated: now, sources: status.sources });

// The job fails, and GitHub writes to the owner, only when Wire can no longer do its main work.
const dark = (name) => !status.sources[name]?.last || Date.now() - Date.parse(status.sources[name].last) > 6 * 3_600_000;
if (dark('OSV') || Object.keys(status.sources).filter(dark).length > Object.keys(status.sources).length / 2) {
  console.error('Wire cannot reach what it depends on.');
  process.exitCode = 1;
}
