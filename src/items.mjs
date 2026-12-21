// The feed's items, in our own words, from the checked fields in data/.
import { packageUrl } from './sources/talk.mjs';
import { compare } from '../plugin/skills/check/versions.mjs';

const DAY = 864e5;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const list = (names, most = 4) => (names.length <= most ? names.join(', ').replace(/, ([^,]*)$/, ' and $1') : `${names.slice(0, most).join(', ')} and ${names.length - most} more`);
export const longDay = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });

export function items({ tools, advisories, shutdowns, releases, papers }, now = Date.now()) {
  const toolOf = new Map(tools.flatMap((t) => [...t.npm.map((n) => [`npm:${n}`, t]), ...t.pypi.map((n) => [`PyPI:${n}`, t])]));
  const recent = (d, days) => now - Date.parse(d) < days * DAY;

  // One hole can be listed under several packages (langflow and langflow-base); it is one item.
  const holes = new Map();
  for (const a of advisories) if (recent(a.published, 45) && !['low', 'unrated'].includes(a.severity)) holes.set(a.id, [...(holes.get(a.id) ?? []), a]);
  const security = [...holes.values()].map((group) => {
    const a = group[0], names = [...new Set(group.map((g) => g.name))], tool = group.map((g) => toolOf.get(`${g.eco}:${g.name}`)).find(Boolean);
    const who = tool ? (names.includes(tool.name) || names.length > 1 ? list(names) : `${tool.name} (${names[0]})`) : `the MCP server ${list(names)}`;
    const fixes = [...new Set(a.ranges.map((r) => r.fixed).filter(Boolean))].sort((x, y) => compare(a.eco, x, y));
    return {
      id: a.id, section: 'security', severity: a.severity, exploited: Boolean(a.exploited), malicious: a.malicious, tool: tool?.slug ?? null, packages: group.map((g) => ({ eco: g.eco, name: g.name })),
      title: a.malicious ? `Malicious code was published in ${who}${a.versions ? `, ${a.versions.length === 1 ? 'version' : 'versions'} ${list(a.versions, 3)}` : ''}` : `${cap(a.kind)} in ${who}`,
      action: a.malicious ? 'If you installed it, remove it and change the passwords and keys that computer could reach.' : fixes.length === 1 ? `Update to ${fixes[0]} or later.` : fixes.length ? `Fixed in ${list(fixes, 6)}.` : 'No fix is listed yet.',
      date: a.published, source: a.url,
    };
  });

  // Several holes of one sort, fixed by one update and published together, read as one line.
  const LEVELS = ['critical', 'high', 'medium'], lines = new Map();
  for (const i of security) {
    const k = [i.title, i.date.slice(0, 10)].join('|'), was = lines.get(k);
    if (!was) { lines.set(k, i); continue; }
    const top = LEVELS.indexOf(i.severity) < LEVELS.indexOf(was.severity) ? i : was, other = top === i ? was : i;
    lines.set(k, { ...top, exploited: i.exploited || was.exploited, also: [...(was.also ?? []), other.id], action: i.action === was.action ? i.action : 'There are several of these, with different fixes. Update to the newest version.' });
  }

  const ends = new Map();
  for (const [provider, all] of Object.entries(shutdowns)) for (const m of all) {
    if (Date.parse(m.date) < now - 7 * DAY) continue;
    const k = `${provider}-${m.date}`;
    ends.set(k, [...(ends.get(k) ?? []), m]);
  }
  const closing = [...ends].map(([k, all]) => {
    const past = Date.parse(all[0].date) + DAY <= now, first = all[0];
    return {
      id: `shutdown-${k.toLowerCase()}`, section: 'shutdowns', severity: null, tool: null, models: all.map((m) => ({ id: m.id, replacements: m.replacements })),
      title: `${first.provider} ${past ? 'shut down' : 'shuts down'} ${list(all.map((m) => m.id), 3)} on ${longDay(first.date)}`,
      action: [...new Set(all.filter((m) => m.replacements.length).map((m) => m.replacements.join(' or ')))].length === 1 ? `${first.provider} suggests ${all.find((m) => m.replacements.length).replacements.join(' or ')}.` : `${first.provider}'s page lists what to use instead of each.`,
      ends: first.date, date: all.map((m) => m.seen).sort()[0], source: first.url,
    };
  });
  const dropped = Object.values(releases).filter((r) => r.dropped).map((r) => ({
    id: `dropped-${r.eco}-${r.name}`, section: 'shutdowns', severity: null, tool: r.tool, packages: [{ eco: r.eco, name: r.name }],
    title: `${r.name} is no longer maintained`, action: 'Its makers marked it so on npm. It will get no security fixes, so look for a replacement.', ends: null, date: r.dropped, source: packageUrl(r, r.latest),
  }));

  const newest = new Map();
  for (const r of Object.values(releases)) {
    if (!r.recent[0]) continue;
    const [version, date] = r.recent[0], was = newest.get(r.tool);
    if (!was || date > was.date) newest.set(r.tool, { r, version, date });
  }
  const names = new Map(tools.map((t) => [t.slug, t.name]));
  const out = [...newest.values()].map(({ r, version, date }) => ({
    id: `release-${r.eco}-${r.name}-${version}`, section: 'releases', severity: null, tool: r.tool, packages: [{ eco: r.eco, name: r.name }], version,
    title: `${names.get(r.tool)} ${version}`, action: null, date, source: packageUrl(r, version),
  }));

  const reading = papers.map((p) => ({ id: `paper-${p.id}`, section: 'research', severity: null, tool: null, title: p.title, votes: p.votes, action: null, date: p.date, source: p.url }));

  const by = (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
  return [...[...lines.values()].sort(by).slice(0, 200), ...closing.sort((a, b) => (Date.parse(a.ends) < now - DAY) - (Date.parse(b.ends) < now - DAY) || a.ends.localeCompare(b.ends)), ...dropped.sort(by), ...out.sort(by), ...reading];
}

export function talk(stories, tools) {
  const names = new Map(tools.map((t) => [t.slug, t.name]));
  return stories.filter((s) => names.has(s.slug)).map((s) => ({
    id: s.id, tool: s.slug, state: s.state, first: s.first, last: s.last, people: s.people, places: s.places, links: s.links.map(({ place, url }) => ({ place, url })), ...(s.proof ? { proof: s.proof, closed: s.closed } : {}),
    title: s.kind === 'security' ? `People are talking about ${names.get(s.slug)} and a security problem` : `People are talking about something new from ${names.get(s.slug)}`,
  })).sort((a, b) => (a.state !== 'open') - (b.state !== 'open') || b.last.localeCompare(a.last));
}
