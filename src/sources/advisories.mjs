// Security advisories from OSV, for a list of packages. Only checked fields are kept: never an
// advisory's own sentences.
import { get, each } from '../http.mjs';
import { affects, normal } from '../../plugin/skills/check/versions.mjs';

const OSV = 'https://api.osv.dev/v1';
const ID = /^(GHSA(-[a-z0-9]{4}){3}|MAL-\d{4}-\d+|PYSEC-\d{4}-\d+|CVE-\d{4}-\d+)$/i;
const VERSION = /^[\w.!+-]{1,60}$/;
const LEVEL = { CRITICAL: 'critical', HIGH: 'high', MODERATE: 'medium', MEDIUM: 'medium', LOW: 'low' };

// What a weakness is called, in plain words. The first that matches wins, worst first.
const KIND = [
  ['malicious code', [506, 507, 509, 510, 511, 912]],
  ['command injection', [77, 78, 88]],
  ['code injection', [94, 95, 96, 1336]],
  ['unsafe deserialization', [502]],
  ['SQL injection', [89, 564]],
  ['a login bypass', [287, 288, 290, 294, 302, 303, 304, 305, 306, 307, 640, 1390]],
  ['a permissions hole', [862, 863, 639, 284, 285, 269, 266, 250, 276, 732, 281]],
  ['file access outside its folder', [22, 23, 24, 25, 35, 36, 59, 61, 73, 98]],
  ['server-side request forgery', [918]],
  ['unsafe file upload', [434]],
  ['leaked secrets', [798, 522, 256, 312, 319, 321, 532, 538, 540]],
  ['an information leak', [200, 201, 203, 208, 209, 359, 497, 552, 668]],
  ['cross-site scripting', [79, 80, 83, 87]],
  ['cross-site request forgery', [352, 346, 1385, 942]],
  ['prompt injection', [1427, 1426]],
  ['a sandbox escape', [693, 265]],
  ['memory corruption', [119, 120, 121, 122, 125, 190, 415, 416, 476, 787]],
  ['a denial of service', [400, 401, 404, 407, 409, 674, 770, 772, 776, 835, 1333]],
  ['an open redirect', [601]],
];

export const kindOf = (cwes = []) => {
  const nums = new Set(cwes.map((c) => Number(String(c).replace(/\D/g, ''))));
  return KIND.find(([, list]) => list.some((n) => nums.has(n)))?.[0] ?? 'a security hole';
};

/** OSV's record for one package, as Wire keeps it. Null when it says nothing usable. */
export function advisory(vuln, eco, name) {
  if (!ID.test(vuln.id ?? '') || vuln.withdrawn) return null;
  const ranges = [], versions = new Set();
  for (const a of vuln.affected ?? []) {
    if (a.package?.ecosystem !== eco || normal(eco, a.package.name ?? '') !== normal(eco, name)) continue;
    let had = false;
    for (const r of a.ranges ?? []) {
      if (r.type === 'GIT') continue;
      let open = null;
      for (const e of r.events ?? []) {
        if (e.introduced !== undefined) { if (open) ranges.push(open); open = { from: e.introduced }; }
        else if (open && e.fixed) { ranges.push({ ...open, fixed: e.fixed }); open = null; }
        else if (open && e.last_affected) { ranges.push({ ...open, last: e.last_affected }); open = null; }
        had = true;
      }
      if (open) ranges.push(open);
    }
    // Some records list exact versions and also an open range from 0. The list is the precise one.
    const listed = a.versions ?? [];
    const onlyOpen = had && ranges.length && ranges.every((r) => r.from === '0' && !r.fixed && !r.last);
    if (listed.length && (!had || (onlyOpen && vuln.id.startsWith('MAL-') && listed.length < 50))) {
      if (onlyOpen) ranges.length = 0;
      listed.forEach((v) => versions.add(v));
    }
  }
  const clean = ranges.filter((r) => [r.from, r.fixed, r.last].every((v) => v === undefined || VERSION.test(v)));
  const list = [...versions].filter((v) => VERSION.test(v)).slice(0, 200);
  if (!clean.length && !list.length) return null;
  const cwes = vuln.database_specific?.cwe_ids ?? vuln.affected?.flatMap((a) => a.database_specific?.cwes?.map((c) => c.cweId) ?? []) ?? [];
  const malicious = vuln.id.startsWith('MAL-') || kindOf(cwes) === 'malicious code' || (vuln.aliases ?? []).some((a) => a.startsWith('MAL-'));
  return {
    id: vuln.id, aliases: (vuln.aliases ?? []).filter((a) => ID.test(a)), eco, name,
    severity: malicious ? 'critical' : LEVEL[vuln.database_specific?.severity] ?? 'unrated',
    kind: malicious ? 'malicious code' : kindOf(cwes), malicious,
    published: new Date(vuln.published ?? vuln.modified).toISOString(),
    ranges: clean, ...(list.length ? { versions: list } : {}),
    url: `https://osv.dev/vulnerability/${vuln.id}`,
  };
}

/** One record per hole: GitHub's reviewed one first, then a malware report, then PyPI's own. */
export function dedupe(list) {
  const rank = (a) => (a.id.startsWith('GHSA') ? 0 : a.id.startsWith('MAL') ? 1 : 2);
  const kept = [], seen = new Set();
  for (const a of [...list].sort((x, y) => rank(x) - rank(y) || x.id.localeCompare(y.id))) {
    const keys = [a.id, ...a.aliases].map((id) => `${a.eco}:${a.name}:${id}`);
    if (keys.some((k) => seen.has(k))) continue;
    // A malware report often repeats GitHub's without naming it: same package, nothing new in it.
    if (a.malicious && a.versions && kept.some((k) => k.malicious && k.eco === a.eco && k.name === a.name && a.versions.every((v) => affects(k.eco, v, k)?.hit))) continue;
    keys.forEach((k) => seen.add(k));
    kept.push(a);
  }
  return kept;
}

const at = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
export async function exploited() {
  const list = (await get(at)).vulnerabilities;
  if (!Array.isArray(list) || list.length < 1000) throw new Error('the CISA list changed its format');
  return list.map((v) => v.cveID).filter((id) => ID.test(id));
}

/** `packages` is ["npm:name", "pypi:name"]. `cache` maps "id|modified" to OSV's records from last time. */
export async function advisories(packages, cache = {}) {
  let todo = packages.map((p) => {
    const [kind, ...rest] = p.split(':');
    return { eco: kind === 'npm' ? 'npm' : 'PyPI', name: rest.join(':') };
  });
  const hits = [];
  for (let round = 0; todo.length; round++) {
    if (round > 20) throw new Error('OSV kept asking for more pages');
    const groups = [];
    for (let i = 0; i < todo.length; i += 1000) groups.push(todo.slice(i, i + 1000));
    const next = [];
    await each(groups, 4, async (group) => {
      const body = JSON.stringify({ queries: group.map((q) => ({ package: { ecosystem: q.eco, name: q.name }, ...(q.page && { page_token: q.page }) })) });
      const { results } = await get(`${OSV}/querybatch`, { method: 'POST', body });
      if (results?.length !== group.length) throw new Error('OSV answered for a different number of packages');
      results.forEach((r, i) => {
        for (const v of r.vulns ?? []) hits.push({ ...group[i], page: undefined, id: v.id, key: `${v.id}|${v.modified}` });
        if (r.next_page_token) next.push({ ...group[i], page: r.next_page_token });
      });
    });
    todo = next;
  }
  const fresh = {};
  const wanted = [...new Map(hits.map((h) => [h.key, h.id]))];
  await each(wanted, 16, async ([key, id]) => {
    if (cache[key]) { fresh[key] = cache[key]; return; }
    const v = await get(`${OSV}/vulns/${encodeURIComponent(id)}`);
    const own = hits.filter((h) => h.key === key).map((h) => advisory(v, h.eco, h.name)).filter(Boolean);
    fresh[key] = own;
  });
  return { cache: fresh, list: dedupe(Object.values(fresh).flat()) };
}
