// New versions of the covered tools: big and middle ones (2.0, 2.1), not every patch.
import { get, each } from '../http.mjs';
import { compare, isStable, parse } from '../../plugin/skills/check/versions.mjs';

const line = (eco, v) => { const p = parse(eco, v); return p && (eco === 'npm' ? p.nums.slice(0, 2) : [p.release[0], p.release[1] ?? 0]).join('.'); };

/** The first stable release of each new x.y in the last `days`, from [[version, date]]. */
export function newLines(eco, list, days = 30, now = Date.now()) {
  const first = new Map();
  for (const [v, date] of list) {
    if (!isStable(eco, v) || !Date.parse(date)) continue;
    const key = line(eco, v);
    if (!first.has(key) || compare(eco, v, first.get(key)[0]) < 0) first.set(key, [v, new Date(date).toISOString()]);
  }
  return [...first.values()].filter(([, d]) => now - Date.parse(d) < days * 864e5).sort((a, b) => b[1].localeCompare(a[1]));
}

export async function releases(tools, before = {}) {
  const todo = tools.flatMap((t) => [...t.npm.map((name) => ({ tool: t.slug, eco: 'npm', name })), ...t.pypi.map((name) => ({ tool: t.slug, eco: 'PyPI', name }))]);
  const out = {};
  let failed = 0;
  await each(todo, 10, async ({ tool, eco, name }) => {
    const key = `${eco === 'npm' ? 'npm' : 'pypi'}:${name}`, was = before[key];
    try {
      if (eco === 'PyPI') {
        const xml = await get(`https://pypi.org/rss/project/${name}/releases.xml`, { json: false });
        const list = [...xml.matchAll(/<item>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?<pubDate>([^<]+)<\/pubDate>/g)].map((m) => [m[1].trim(), m[2]]);
        // PyPI lists only the last 40 releases, so the oldest line in it may have begun earlier.
        const oldest = list.length >= 40 ? line(eco, list.at(-1)[0]) : null;
        const fresh = newLines(eco, list).filter(([v]) => line(eco, v) !== oldest);
        out[key] = { tool, eco, name, latest: list.find(([v]) => isStable(eco, v))?.[0] ?? null, recent: merge(eco, was?.recent, fresh) };
        return;
      }
      const at = `https://registry.npmjs.org/${name.replace('/', '%2F')}`;
      const now = await get(`${at}/latest`);
      const same = was && was.latest === now.version;
      const recent = same ? was.recent : newLines(eco, Object.entries((await get(at, { limit: 120e6 })).time ?? {}).filter(([v]) => !['created', 'modified'].includes(v)));
      out[key] = { tool, eco, name, latest: now.version, recent: recent.filter(([, d]) => Date.now() - Date.parse(d) < 30 * 864e5), ...(now.deprecated ? { dropped: was?.dropped ?? new Date().toISOString() } : {}) };
    } catch (error) {
      failed++;
      if (was) out[key] = was;
    }
  });
  if (failed > todo.length / 4) throw new Error(`${failed} of ${todo.length} packages could not be read`);
  return out;
}

function merge(eco, old = [], fresh) {
  const all = new Map([...old, ...fresh].map((r) => [line(eco, r[0]), r]));
  return [...all.values()].filter(([, d]) => Date.now() - Date.parse(d) < 30 * 864e5).sort((a, b) => b[1].localeCompare(a[1]));
}
