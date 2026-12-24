// What hangs on the wire at the top of the page: a few things in the feed today, good and bad. What is said of
// each is what the check itself finds, so the page can never say more than the check would.
import { longDay } from './items.mjs';
import { compareAll } from '../plugin/skills/check/check.mjs';

const DAY = 864e5, ROOM = 14;   // letters a shirt has room for
const short = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** A long name on two lines, broken at a dash. */
export function wrap(name, most = 10) {
  if (name.length <= most) return [name];
  const cuts = [...name.matchAll(/-/g)].map((m) => m.index).filter((i) => i > 2);
  const at = cuts.sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2))[0];
  return at ? [name.slice(0, at), name.slice(at)] : [name];
}

/** The first version from this one on that has nothing listed against it, or nothing if there is none yet. */
export function clear(feed, { eco, name }, version, now = Date.now()) {
  for (let n = 0; version && n < 20; n++) {
    const f = compareAll(feed, { packages: [{ eco, name, version, where: 'x' }], servers: [], models: [] }, { now }).found.find((x) => x.type === 'security');
    if (!f) return version;
    if (f.unfixed || f.fixed === version) return null;
    version = f.fixed;
  }
  return null;
}

/** What to look at first: the newest malicious release, the newest serious hole, and the next two shutdowns. One
 *  package with several new holes is one thing to do, and the version named has none of them. */
export function urgent({ all, feed, tools }, now = Date.now()) {
  const names = new Map(tools.map((t) => [t.slug, t.name])), out = [], security = all.filter((i) => i.section === 'security');
  const bad = security.filter((i) => i.malicious), first = bad.find((i) => i.tool) ?? bad[0];
  if (first) out.push({ name: first.packages[0].name, what: `${first.title}.`, act: first.action, source: first.source, date: first.date });
  const holes = security.filter((i) => !i.malicious && ['critical', 'high'].includes(i.severity) && i.packages[0].name !== first?.packages[0].name);
  const hole = holes.find((i) => i.exploited) ?? holes.find((i) => i.tool) ?? holes[0];
  if (hole) {
    const p = hole.packages[0], same = security.filter((i) => !i.malicious && i.packages.some((x) => x.eco === p.eco && x.name === p.name)), more = same.length > 1;
    const worst = same.some((i) => i.severity === 'critical') ? 'critical' : 'high';
    const fix = clear(feed, p, /^Update to (\S+) or later/.exec(hole.action)?.[1], now);
    out.push({ name: p.name, what: `${more ? `${same.length} new holes in ${names.get(hole.tool) ?? p.name}, the worst rated ${worst}` : `${hole.title}, rated ${hole.severity}`}.${same.some((i) => i.exploited) ? ' Attackers are using this now.' : ''}`, act: fix ? `Update to ${fix} or later.` : more ? 'Update to the newest version.' : hole.action, source: hole.source, date: hole.date });
  }
  for (const i of all.filter((x) => x.section === 'shutdowns' && x.ends && Date.parse(x.ends) + DAY > now).slice(0, 2)) out.push({ name: i.models[0].id, what: `${i.title}.`, act: i.action, source: i.source, ends: i.ends });
  return out;
}

export function hang({ all, feed, tools, advisories, releases }, now = Date.now()) {
  const found = (eco, name, version) => compareAll(feed, { packages: [{ eco, name, version, where: 'x' }], servers: [], models: [] }, { now }).found.find((f) => f.type === 'security');
  const latest = new Map(Object.values(releases).map((r) => [`${r.eco}:${r.name}`, r.latest]));
  const toolOf = new Map(tools.flatMap((t) => [...t.npm.map((n) => [`npm:${n}`, t.slug]), ...t.pypi.map((n) => [`PyPI:${n}`, t.slug])]));
  const newest = advisories.filter((a) => toolOf.has(`${a.eco}:${a.name}`) && a.name.length <= ROOM && Date.parse(a.published)).sort((a, b) => b.published.localeCompare(a.published));
  // A version to hang up instead: the one the check names, or the newest, and only if nothing is listed for it.
  const instead = (a, f) => [f?.fixed, latest.get(`${a.eco}:${a.name}`)].find((v) => v && !found(a.eco, a.name, v));

  const bad = [], used = new Set();
  for (const a of newest.filter((x) => x.malicious)) {
    const version = a.versions?.at(-1) ?? a.ranges[0]?.last ?? a.ranges[0]?.from, f = version && version !== '0' && found(a.eco, a.name, version), use = f?.malicious && instead(a, f);
    if (!use) continue;
    used.add(toolOf.get(`${a.eco}:${a.name}`));
    bad.push({ s: 'towel', n: [a.name, version], t: ['Malicious', 'release'], fix: { n: [a.name, use], t: ['No holes', 'listed'] }, say: `${a.name} ${version} has malicious code in it. Use ${use} instead.` });
    break;
  }
  const ending = new Set(feed.models.map((m) => m.id));
  const model = feed.models.filter((m) => Date.parse(m.date) > now + 3 * DAY && m.replacements?.length && !ending.has(m.replacements[0]) && !/tts|audio|image|realtime|whisper|transcribe|embed/.test(m.id)).sort((a, b) => a.date.localeCompare(b.date) || a.id.length - b.id.length)[0];
  if (model) bad.push({ s: 'sock', n: wrap(model.id), t: [`Ends ${short(model.date)}`], fix: { n: wrap(model.replacements[0]), t: ['Still on'] }, say: `${model.provider} shuts ${model.id} down on ${longDay(model.date)}. It suggests ${model.replacements[0]}.` });
  for (const a of newest) {
    const [r, more] = a.ranges ?? [];
    if (a.malicious || more || r?.from !== '0' || !r.fixed || a.versions?.length || ['low', 'unrated'].includes(a.severity) || used.has(toolOf.get(`${a.eco}:${a.name}`))) continue;
    const use = instead(a, found(a.eco, a.name, r.fixed) ?? { fixed: r.fixed });
    if (!use) continue;
    used.add(toolOf.get(`${a.eco}:${a.name}`));
    bad.push({ s: 'shirt', n: [a.name, `before ${r.fixed}`], t: ['Known hole'], fix: { n: [a.name, use], t: ['None listed'] }, say: `${a.name} before ${r.fixed} has a known hole: ${a.kind}, rated ${a.severity}. Use ${use} or later.` });
    break;
  }
  const good = all.filter((i) => i.section === 'releases' && !used.has(i.tool) && !found(i.packages[0].eco, i.packages[0].name, i.version))
    .map((i) => ({ name: i.title.slice(0, -i.version.length - 1), i })).filter(({ name }) => name.length <= ROOM).slice(0, 4)
    .map(({ name, i }, k) => ({ s: k % 2 && k < 3 ? 'shirt' : k ? 'towel' : 'shirt', c: k % 2 ? 'white' : 'ink', n: [name, i.version], t: [`New, ${short(i.date)}`], say: `${name} ${i.version} came out on ${longDay(i.date)}.` }));

  // Good and bad in turn, starting and ending with a good one. A phone has room for three.
  const line = [];
  for (let k = 0; k < Math.max(good.length, bad.length); k++) line.push(...[good[k], bad[k] && { ...bad[k], c: 'red', fix: { ...bad[k].fix, c: 'wire' } }].filter(Boolean));
  const small = new Set([bad[0]?.say, good[1]?.say, bad[1]?.say]);
  return line.map((i) => ({ ...i, ...(small.has(i.say) && { m: 1 }) }));
}
