// What the page leads with, and what hangs on its wire: the red things on the wire are the urgent ones under it. What
// is said of each is what the check itself finds, so the page can never say more than the check would.
import { compareAll } from '../plugin/skills/check/check.mjs';
import { ending, fresh, holed, malicious } from '../site/pieces.js';

const DAY = 864e5, ROOM = 14;   // letters a shirt has room for
const NODE = "import path from 'node:path';";
/** The check's own code as a browser can load it. The only thing it asks Node for is the last part of a path. */
export function inBrowser(code) {
  const out = code.replace(NODE, "const basename = (p) => p.replace(/\\/+$/, '').split('/').pop(), path = { basename, posix: { basename } };");
  if (/^import .*'node:/m.test(out)) throw new Error('a file the page uses now needs Node');
  return out;
}

const finder = (feed, now) => (eco, name, version) => compareAll(feed, { packages: [{ eco, name, version, where: 'x' }], servers: [], models: [] }, { now }).found.find((x) => x.type === 'security');

/** The first version from this one on that has nothing listed against it, or nothing if there is none yet. */
export function clear(feed, { eco, name }, version, now = Date.now()) {
  const found = finder(feed, now);
  for (let n = 0; version && n < 20; n++) {
    const f = found(eco, name, version);
    if (!f) return version;
    if (f.unfixed || f.fixed === version) return null;
    version = f.fixed;
  }
  return null;
}

/** The security news as the page lists it: well-known tools and malicious releases first (small servers' holes are in
 *  the feed and the check), and several holes in one package as one row, naming a version that has none of them. */
export function grouped({ all, feed, tools }, now = Date.now()) {
  const names = new Map(tools.map((t) => [t.slug, t.name])), RANK = ['critical', 'high', 'medium', 'low'], by = new Map(), out = [];
  for (const i of all.filter((x) => x.section === 'security').sort((a, b) => Boolean(b.tool || b.malicious) - Boolean(a.tool || a.malicious))) {
    const p = i.packages[0], key = `${p.eco}:${p.name}`;
    if (i.malicious || i.packages.length > 1) out.push(i); else if (by.has(key)) by.get(key).push(i); else { by.set(key, [i]); out.push(by.get(key)); }
  }
  return out.map((g) => {
    if (!Array.isArray(g)) return g;
    if (g.length === 1) return g[0];
    const p = g[0].packages[0], use = clear(feed, p, /^Update to (\S+) or later/.exec(g[0].action ?? '')?.[1], now);
    return { ...g[0], title: `${g.length} holes in ${names.get(g[0].tool) ?? p.name}`, severity: g.map((i) => i.severity).sort((a, b) => (RANK.indexOf(a) + 9) % 9 - (RANK.indexOf(b) + 9) % 9)[0] ?? g[0].severity, action: use ? `Update to ${use} or later.` : 'Update to the newest version.', same: g };
  });
}

/** What to look at first: the newest malicious release, the newest serious hole, and the next two shutdowns. One
 *  package with several new holes is one thing to do, and the version named has none of them. `piece` is how each
 *  hangs on the wire. */
export function urgent({ all, feed, tools, releases = {} }, now = Date.now()) {
  const names = new Map(tools.map((t) => [t.slug, t.name])), out = [], security = all.filter((i) => i.section === 'security');
  const latest = new Map(Object.values(releases).map((r) => [`${r.eco}:${r.name}`, r.latest]));
  const bad = security.filter((i) => i.malicious), first = bad.find((i) => i.tool) ?? bad[0];
  if (first) {
    const p = first.packages[0], a = feed.advisories.find((x) => x.id === first.id), version = a?.versions?.at(-1) ?? a?.ranges?.[0]?.last ?? '';
    const use = version && clear(feed, p, finder(feed, now)(p.eco, p.name, version)?.fixed ?? latest.get(`${p.eco}:${p.name}`), now);
    out.push({ name: p.name, what: `${first.title}.`, act: `${first.action}${use ? ` If you still need it, use ${use}.` : ''}`, source: first.source, date: first.date, piece: malicious(p.name, version, use) });
  }
  const holes = security.filter((i) => !i.malicious && ['critical', 'high'].includes(i.severity) && i.packages[0].name !== first?.packages[0].name);
  const hole = holes.find((i) => i.exploited) ?? holes.find((i) => i.tool) ?? holes[0];
  if (hole) {
    const p = hole.packages[0], same = security.filter((i) => !i.malicious && i.packages.some((x) => x.eco === p.eco && x.name === p.name)), more = same.length > 1;
    const worst = same.some((i) => i.severity === 'critical') ? 'critical' : 'high';
    const use = clear(feed, p, /^Update to (\S+) or later/.exec(hole.action)?.[1], now);
    const what = `${more ? `${same.length} new holes in ${names.get(hole.tool) ?? p.name}, the worst rated ${worst}` : `${hole.title}, rated ${hole.severity}`}.${same.some((i) => i.exploited) ? ' Attackers are using this now.' : ''}`;
    const act = use ? `Update to ${use} or later.` : more ? 'Update to the newest version.' : hole.action;
    out.push({ name: p.name, what, act, source: hole.source, date: hole.date, piece: { ...holed(p.name, '', same.length, use), t: [more ? `${same.length} new holes` : 'New hole'], say: `${what} ${act}` } });
  }
  const gone = new Set(feed.models.map((m) => m.id));
  for (const i of all.filter((x) => x.section === 'shutdowns' && x.ends && Date.parse(x.ends) + DAY > now).slice(0, 2)) {
    const m = i.models[0];
    out.push({ name: m.id, what: `${i.title}.`, act: i.action, source: i.source, ends: i.ends, piece: ending(m.id, i.ends, m.replacements?.find((r) => !gone.has(r)), now) });
  }
  return out;
}

/** The urgent things, and new versions that nothing is listed against. */
export function hang({ all, feed, urgent: first }, now = Date.now()) {
  const found = finder(feed, now), taken = new Set(first.map((i) => i.name));
  const good = all.filter((i) => i.section === 'releases' && !taken.has(i.packages[0].name) && !found(i.packages[0].eco, i.packages[0].name, i.version))
    .map((i) => ({ name: i.title.slice(0, -i.version.length - 1), i })).filter(({ name }) => name.length <= ROOM).slice(0, 7 - Math.min(4, first.length));
  return [...first.map((i) => i.piece), ...good.map(({ name, i }, k) => fresh(name, i.version, i.date, k))];
}
