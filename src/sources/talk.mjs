// The unconfirmed lane: what people are saying about a covered tool. Nothing they wrote is kept, only
// that they wrote it: which tool, what sort of thing, where, how many people, and when.
import { get, each } from '../http.mjs';

const SECURITY = /\b(vulnerabilit(y|ies)|exploit(s|ed)?|malware|malicious|compromised|backdoor(ed)?|hacked|hijack(ed|ing)?|data (leak|breach)|breach(ed)?|rce|zero.?day|0.?day|supply.chain attack|cve-\d{4}-\d+)\b/i;
const NEW = /\b(leak(s|ed)?|rumou?r(s|ed)?|upcoming|spotted|unreleased|coming soon)\b/i;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What a post is about: { slug, kind } for each covered tool it names, or nothing. */
export function about(text, tools) {
  const kind = SECURITY.test(text) ? 'security' : NEW.test(text) ? 'new' : null;
  if (!kind) return [];
  return tools.filter((t) => t.talk && new RegExp(`(^|[^\\w-])${escape(t.talk).replace(/[ -]/g, '[ -]?')}($|[^\\w-])`, 'i').test(text)).slice(0, 3).map((t) => ({ slug: t.slug, kind }));
}

export async function hackerNews(tools) {
  const since = Math.floor(Date.now() / 1000 - 3 * 86400);
  const out = [];
  for (let page = 0; page < 10; page++) {
    const { hits, nbPages } = await get(`https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=1000&page=${page}&numericFilters=created_at_i>${since},points>=5`);
    if (!Array.isArray(hits)) throw new Error('Hacker News search changed its format');
    for (const h of hits) for (const a of about(h.title ?? '', tools)) if (/^\d+$/.test(h.objectID)) out.push({ ...a, place: 'Hacker News', who: h.author, weight: h.points, at: h.created_at, url: `https://news.ycombinator.com/item?id=${h.objectID}` });
    if (page + 1 >= nbPages) break;
  }
  return out;
}

export async function bluesky(tools) {
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const all = await each(tools.filter((t) => t.talk), 4, async (t) => {
    const { posts } = await get(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?sort=latest&limit=100&since=${since}&q=${encodeURIComponent(`"${t.talk}"`)}`);
    if (!Array.isArray(posts)) throw new Error('Bluesky search changed its format');
    return posts.flatMap((p) => about(p.record?.text ?? '', [t]).map((a) => ({ ...a, place: 'Bluesky', who: p.author?.did, weight: (p.likeCount ?? 0) + (p.repostCount ?? 0), at: p.indexedAt, id: /^at:\/\/(did:plc:[a-z0-9]+)\/app\.bsky\.feed\.post\/([a-z0-9]+)$/.exec(p.uri ?? '') })))
      .filter((p) => p.id).map(({ id, ...p }) => ({ ...p, url: `https://bsky.app/profile/${id[1]}/post/${id[2]}` }));
  });
  return all.flat();
}

export async function mastodon(tools) {
  const tags = ['infosec', 'cybersecurity', 'ai', 'llm', 'mcp', 'supplychain'];
  const all = await each(tags, 2, async (tag) => {
    const posts = await get(`https://mastodon.social/api/v1/timelines/tag/${tag}?limit=40`);
    if (!Array.isArray(posts)) throw new Error('Mastodon changed its format');
    return posts.flatMap((p) => about(String(p.content ?? '').replace(/<[^>]+>/g, ' '), tools).map((a) => ({ ...a, place: 'Mastodon', who: p.account?.acct, weight: (p.reblogs_count ?? 0) + (p.favourites_count ?? 0), at: p.created_at, url: p.url })));
  });
  // A post's address is its server's own, so only an ordinary post address is kept.
  return all.flat().filter((p) => /^https:\/\/[a-z0-9.-]+\/@[\w.@-]+\/\d+$/i.test(p.url ?? ''));
}

// A place counts once several people there are talking, so one person posting cannot make a story.
const people = (ps) => new Set(ps.map((p) => p.who)).size;
const liked = (ps) => ps.reduce((n, p) => n + p.weight, 0);
const HEARD = { 'Hacker News': (ps) => ps.some((p) => p.weight >= 20), Bluesky: (ps) => people(ps) >= 3 && liked(ps) >= 5, Mastodon: (ps) => people(ps) >= 3 };

/** The places where a story is really being discussed; none unless it is loud in one or heard in two. */
export function heard(list) {
  const at = (place) => list.filter((p) => p.place === place);
  const places = [...new Set(list.map((p) => p.place))].filter((place) => HEARD[place](at(place)));
  return places.length >= 2 || places.includes('Hacker News') || (places[0] && liked(at(places[0])) >= 50) ? places : [];
}

/** Posts gathered into stories, joined to the ones already open. */
export function stories(posts, before = [], now = Date.now()) {
  const groups = new Map();
  for (const p of posts) { const k = `${p.slug}:${p.kind}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
  const open = before.map((s) => ({ ...s }));
  for (const [key, list] of groups) {
    const places = heard(list);
    const [slug, kind] = key.split(':');
    let story = open.find((s) => s.slug === slug && s.kind === kind && s.state === 'open');
    if (!story) {
      if (!places.length) continue;
      // What was settled a moment ago is not news again because people are still talking about it.
      if (open.some((s) => s.slug === slug && s.kind === kind && now - Date.parse(s.closed) < 7 * 864e5)) continue;
      const first = list.map((p) => p.at).sort()[0];
      story = { id: `${slug}-${kind}-${first.slice(0, 10)}`, slug, kind, state: 'open', first, links: [] };
      open.push(story);
    }
    story.places = [...new Set([...(story.places ?? []), ...places])];
    story.people = Math.max(story.people ?? 0, new Set(list.map((p) => `${p.place}:${p.who}`)).size);
    story.last = [story.last ?? '', ...list.map((p) => p.at)].sort().at(-1);
    const links = [...story.links, ...list.map(({ place, url, weight }) => ({ place, url, weight }))].sort((a, b) => b.weight - a.weight);
    // One link a person: both addresses begin with who wrote it.
    const by = (l) => (l.place === 'Hacker News' ? l.url : l.url.replace(/\/(post\/)?[^/]+$/, ''));
    story.links = links.filter((l, i) => links.findIndex((x) => by(x) === by(l)) === i).slice(0, 5);
  }
  return open;
}

/** Closes what an official source has backed, and what nothing backed in 14 days. */
export function settle(list, { advisories, releases, tools }, now = Date.now()) {
  const names = new Map(tools.map((t) => [t.slug, new Set([...t.npm.map((n) => `npm:${n}`), ...t.pypi.map((n) => `PyPI:${n}`)])]));
  return list.map((s) => {
    if (s.state !== 'open') return s;
    const after = Date.parse(s.first) - 2 * 864e5, mine = names.get(s.slug) ?? new Set();
    const proof = s.kind === 'security'
      ? advisories.filter((a) => mine.has(`${a.eco}:${a.name}`) && Date.parse(a.published) >= after && a.severity !== 'low').sort((a, b) => a.published.localeCompare(b.published))[0]?.url
      : Object.values(releases).filter((r) => r.tool === s.slug).flatMap((r) => r.recent.map(([v, d]) => ({ d, url: packageUrl(r, v) }))).filter((r) => Date.parse(r.d) >= Date.parse(s.first)).sort((a, b) => a.d.localeCompare(b.d))[0]?.url;
    if (proof) return { ...s, state: 'confirmed', closed: new Date(now).toISOString(), proof };
    if (now - Date.parse(s.first) > 14 * 864e5) return { ...s, state: 'never confirmed', closed: new Date(now).toISOString() };
    return s;
  });
}

export const packageUrl = (r, v) => (r.eco === 'npm' ? `https://www.npmjs.com/package/${r.name}/v/${v}` : `https://pypi.org/project/${r.name}/${v}/`);
