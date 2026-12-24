// The check in the page: compares a pasted list with Wire's feed (/v1/check.json), here in the browser. Pure: no
// page, no network. versions.js and commands.js are the daily check's own code.
import { addressed, installs, notebook } from './commands.js';
import { affects, compare, normal, parse } from './versions.js';

const NAME = /^(@[\w.~-]+\/)?[A-Za-z0-9_][\w.~-]{0,119}$/;
const RANK = { critical: 0, high: 1, medium: 2, unrated: 3, low: 4 };

/** The feed, ready to look things up in. Throws if it is not Wire's feed, so that nothing is compared with it. */
export function open(raw) {
  if (raw?.wire !== 1 || !Date.parse(raw.updated) || !raw.advisories?.length || !raw.models?.length) throw new Error('not the feed');
  const key = (x) => `${x.eco}:${normal(x.eco, x.name)}`, by = new Map();
  for (const a of raw.advisories) by.set(key(a), [...(by.get(key(a)) ?? []), { ...a, malicious: Boolean(a.malicious), exploited: Boolean(a.exploited), ranges: a.ranges ?? [], versions: a.versions ?? [] }]);
  const dropped = new Map(raw.dropped.map((d) => [key(d), d.url]));
  return { updated: raw.updated, staleAfterHours: raw.staleAfterHours, missing: raw.missing ?? [], by, dropped, known: new Set([...by.keys(), ...dropped.keys(), ...raw.tools.map(key)]), models: new Map(raw.models.map((m) => [m.id, m])) };
}
/** Adds the published MCP packages (/v1/servers.json) to what is followed. */
export const follow = (feed, packages) => { for (const p of packages) { const i = p.indexOf(':'), eco = p.slice(0, i) === 'npm' ? 'npm' : 'PyPI'; feed.known.add(`${eco}:${normal(eco, p.slice(i + 1))}`); } };

/* ---- reading what was pasted ---- */

const plain = (v) => v.replace(/^[v=\s]+/, '');
const bump = (v, at) => { const n = plain(v).split(/[-+]/)[0].split('.').map((x) => parseInt(x, 10) || 0); while (n.length < 3) n.push(0); return n.map((x, i) => (i < at ? x : i === at ? x + 1 : 0)).join('.'); };

/** What a specifier allows: { exact } | { spans: [{ lo, hi, hiIn }] } | null when it cannot be told. */
export function allows(eco, spec) {
  spec = String(spec ?? '').trim();
  if (!spec || spec === '*' || spec === 'latest' || spec === 'x') return null;
  if (eco === 'npm') {
    if (spec.startsWith('npm:')) return null;
    if (/^[v=]?\s*\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/.test(spec)) return { exact: plain(spec) };
    const spans = [];
    for (const part of spec.split('||')) {
      const p = part.trim(), hy = /^(\S+)\s+-\s+(\S+)$/.exec(p);
      const s = hy ? { lo: hy[1], loIn: true, hi: hy[2], hiIn: true } : { lo: '0', loIn: true, hi: null, hiIn: false };
      if (!hy) {
        const bits = p.replace(/(>=|<=|>|<|\^|~|=)\s+/g, '$1').split(/\s+/);
        for (const b of bits) {
          const m = /^(>=|<=|>|<|\^|~|=|v)?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(-[\w.-]+)?(?:\+[\w.-]+)?$/i.exec(b);
          if (!m) return null;
          const got = [m[2], m[3], m[4]].filter((x) => x !== undefined && /^\d+$/.test(x)).length, v = [m[2], m[3], m[4]].map((x) => (/^\d+$/.test(x ?? '') ? x : 0)).join('.') + (m[5] ?? ''), op = m[1] ?? '';
          if (op === '>=') { s.lo = v; } else if (op === '>') { s.lo = got < 3 ? bump(v, got - 1) : v; s.loIn = got < 3; } else if (op === '<') { s.hi = v; s.hiIn = false; } else if (op === '<=') { s.hi = got < 3 ? bump(v, got - 1) : v; s.hiIn = got === 3; }
          else { s.lo = v; const at = op === '^' ? (+m[2] || got === 1 ? 0 : +(m[3] || 0) || got === 2 ? 1 : 2) : op === '~' ? (got === 1 ? 0 : 1) : got - 1; if (got === 3 && !['^', '~'].includes(op)) { s.hi = v; s.hiIn = true; } else s.hi = bump(v, at); }
        }
      }
      if (!parse(eco, s.lo) || (s.hi && !parse(eco, s.hi))) return null;
      spans.push(s);
    }
    return { spans };
  }
  const s = { lo: '0', loIn: true, hi: null, hiIn: false };
  for (const b of spec.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(===?|>=|<=|>|<|~=|!=)\s*([\w.!+*-]+)$/.exec(b);
    if (!m) return null;
    const [, op, v] = m, star = v.endsWith('.*'), base = star ? v.slice(0, -2) : v;
    if (!parse(eco, base)) return null;
    const up = (at) => { const n = base.split(/[^\d.]/)[0].split('.').map(Number).slice(0, at + 1); n[at] = (n[at] ?? 0) + 1; return n.join('.'); };
    if (op === '==' || op === '===') { if (!star) return { exact: v }; s.lo = base; s.hi = up(base.split('.').length - 1); s.hiIn = false; }
    else if (op === '>=') s.lo = base; else if (op === '>') { s.lo = base; s.loIn = false; } else if (op === '<') { s.hi = base; s.hiIn = false; } else if (op === '<=') { s.hi = base; s.hiIn = true; }
    else if (op === '~=') { s.lo = base; s.hi = up(Math.max(0, base.split('.').length - 2)); s.hiIn = false; }
  }
  return { spans: [s] };
}

const inside = (eco, v, s) => { const a = compare(eco, v, s.lo), b = s.hi ? compare(eco, v, s.hi) : -1; return a === null || b === null ? null : (s.loIn ? a >= 0 : a > 0) && (s.hiIn ? b <= 0 : b < 0); };
/** Whether any version a span allows is one a hole names. An unreadable bound counts as a maybe. */
function touches(eco, a, s) {
  if (a.versions.some((v) => inside(eco, v, s) !== false)) return true;
  return a.ranges.some((r) => {
    const start = r.from === '0' || !s.hi ? 1 : compare(eco, s.hi, r.from), end = r.fixed ?? r.last, stop = end ? compare(eco, s.lo, end) : -1;
    if (start === null || stop === null) return true;
    return (start > 0 || (start === 0 && s.hiIn)) && (r.fixed ? stop < 0 : s.loIn ? stop <= 0 : stop < 0);
  });
}

// Lock files that are not JSON, told apart by what is in them because a paste has no name. The same patterns as the
// daily check's (plugin/skills/check/project.mjs); a test holds the two together.
const LOCKS = [
  [/^# yarn lockfile|^__metadata:/m, 'npm', /^"?((?:@[^/@\s"]+\/)?[^@\s"]+)@[^\n]*:\n(?: {2}[^\n]*\n)*? {2}version:? "?([^"\n]+)"?/gm],
  [/^lockfileVersion:/m, 'npm', /^ {2}['"]?\/?((?:@[^/@\s'"]+\/)?[^@/\s'":]+)[@/](\d[^\s'"(_:]*)/gm],
  [/^\[\[package\]\]/m, 'PyPI', /^\[\[package\]\]\nname = "([^"]+)"\nversion = "([^"]+)"/gm],
  [/^\s*"lockfileVersion": \d+,[^]*^\s*"[^"\n]+": \["/m, 'npm', /\[\s*"((?:@[^/"]+\/)?[^@"]+)@(\d[^"]*)"/g],
];
/** The requirement strings in a pyproject.toml: the project's own, its extras and its groups. */
const project = (t) => t.split(/^(?=\[)/m).flatMap((part) => {
  const head = /^\[+([^\]]+)\]+/.exec(part)?.[1].trim() ?? '';
  if (/^tool\.poetry\.(group\.[\w-]+\.)?(dev-)?dependencies$/.test(head)) return [...part.matchAll(/^([A-Za-z0-9][\w.-]*)\s*=/gm)].map((m) => m[1]).filter((n) => n !== 'python').map((n) => `${n};`);
  const want = head === 'project' ? /^dependencies$/ : /^(project\.optional-dependencies|dependency-groups)$/.test(head) ? /./ : null;
  return want ? [...part.matchAll(/^([\w.-]+)\s*=\s*\[((?:[^\]"']|"[^"\n]*"|'[^'\n]*')*)\]/gm)].filter((m) => want.test(m[1])).flatMap((m) => [...m[2].matchAll(/["']([^"'\n]+)["']/g)].map((d) => d[1])) : [];
});

/** Model names that code asks for, by the daily check's rule: a whole quoted string, or a whole value in YAML or TOML. */
export function modelsIn(text, known) {
  const out = new Map();
  text.split('\n').forEach((line, i) => {
    if (line.length > 2000) return;
    const said = [...line.matchAll(/(["'`])([^"'`\s]{2,100})\1/g)].map((m) => m[2]), value = /^\s*-?\s*[\w.-]*model[\w.-]*\s*[:=]\s*([\w./:-]+)\s*(#.*)?$/i.exec(line);
    for (const v of value ? [...said, value[1]] : said) {
      const id = known.has(v) ? v : v.split('/').pop();
      if (known.has(id) && !out.has(id) && ((id.length >= 6 && /\d/.test(id)) || /model|engine|deployment/i.test(line))) out.set(id, i + 1);
    }
  });
  return out;
}

const CODE = /\.(m?[jt]sx?|cjs|cts|mts|py|go|rb|java|kt|php|rs|cs|swift|vue|svelte|astro|html?)$/i, SHELL = /^(Dockerfile|Containerfile)([.-].+)?$|\.(Dockerfile|sh|bash)$/i;
const LOCK = /^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lock|deno\.lock|uv\.lock|poetry\.lock|pdm\.lock|Pipfile\.lock)$/;
const LIST = /^(package\.json|pyproject\.toml|\.?mcp\.json|mcp_config\.json|claude_desktop_config\.json)$|requirements[^/]*\.(txt|in)$/i;
export const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'vendor', 'venv', '.venv', 'env', '__pycache__', '.next', 'target', 'coverage', '.tox', '.cache', 'site-packages']);
/** Whether a file in a dropped folder is worth opening, and how large it may be. Never a .env file. */
export function wanted(path) {
  const base = path.split('/').pop();
  if (/^\.env/i.test(base)) return 0;
  if (LOCK.test(base)) return 4e7;
  return LIST.test(base) || /(^|\/)requirements\/[^/]+\.(txt|in)$/i.test(path) ? 2e6 : CODE.test(base) || SHELL.test(base) || /\.(ipynb|ya?ml|toml|json)$/i.test(base) ? 524288 : 0;
}

/** Reads one file, by what it is called and what is in it. */
export function file(path, text, feed) {
  const base = path.split('/').pop(), t = text.replace(/\r\n?/g, '\n'), named = (list, models = new Map()) => {
    const packages = list.filter(([, n]) => NAME.test(n)).map(([eco, name, version]) => ({ eco, name, spec: version ?? null, exact: true, where: path }));
    return { kind: 'code', packages, models: [...models.keys()], at: new Map([...models].map(([id, line]) => [id, `${path}:${line}`])), odd: [] };
  };
  if (SHELL.test(base)) return named(installs(t));
  if (CODE.test(base)) return named(/\.(py|go|rb|java|kt|php|rs|cs|swift)$/i.test(base) ? [] : addressed(t), modelsIn(t, feed.models));
  if (/\.ipynb$/i.test(base)) return named(notebook(t), modelsIn(t, feed.models));
  if (/\.ya?ml$/i.test(base) && !LOCK.test(base)) return named(/^\s*(-\s+)?(runs-on|run|script|steps):/m.test(t) ? installs(t) : [], modelsIn(t, feed.models));
  if (/\.toml$/i.test(base) && base !== 'pyproject.toml') return named([], modelsIn(t, feed.models));
  const got = read(t, feed);
  if (got.broken) return got;
  // Any other JSON file is only looked through for model names, by the rule for code.
  if (/\.json$/i.test(base) && !LOCK.test(base) && !LIST.test(base) && got.kind === 'json') return named([], modelsIn(t, feed.models));
  return { ...got, packages: got.packages.map((p) => ({ ...p, where: path })), at: new Map(got.models.map((id) => [id, path])) };
}

/** Several files as one list. What a lock file says is installed counts, and not the range a package.json asks for. */
export function join(all) {
  const locked = new Set(all.filter((r) => r.kind === 'lock').flatMap((r) => r.packages.map((p) => `${p.eco}:${normal(p.eco, p.name)}`)));
  const packages = new Map(), at = new Map();
  for (const r of all) {
    for (const p of r.packages) {
      const key = `${p.eco}:${normal(p.eco, p.name)}`, one = `${key}@${p.spec ?? ''}`;
      if (!packages.has(one) && (r.kind === 'lock' || !locked.has(key) || (p.exact && p.spec))) packages.set(one, p);
    }
    for (const [id, where] of r.at ?? []) if (!at.has(id)) at.set(id, where);
  }
  return { packages: [...packages.values()], models: [...at.keys()], at, odd: all.flatMap((r) => r.odd) };
}

/** Reads a pasted list into { packages: [{ eco, name, spec, exact }], models: [id], odd: [line], kind }. */
export function read(text, feed) {
  const packages = new Map(), models = new Set(), odd = [];
  const add = (eco, name, spec, exact) => { if (NAME.test(name)) packages.set(`${eco}:${normal(eco, name)}@${spec ?? ''}`, { eco, name, spec: spec || null, exact }); else odd.push(name); };
  const model = (word) => { const id = word.replace(/^(?:openai|anthropic|google|gemini|models)\//i, ''); if (feed.models.has(id)) { models.add(id); return true; } return false; };
  let t = text.replace(/\r\n?/g, '\n').trim();
  const lock = LOCKS.find(([is]) => is.test(t));
  if (lock) {
    for (const [, name, version] of t.matchAll(lock[2])) add(lock[1], name, version.trim(), true);
    return { kind: 'lock', packages: [...packages.values()], models: [], odd };
  }
  // A pasted Dockerfile or workflow: what its commands install.
  if (/^FROM \S+/m.test(t) && /^(RUN|CMD|COPY|ENTRYPOINT|WORKDIR) /m.test(t) || /^\s*runs-on:/m.test(t)) {
    for (const [eco, name, version] of installs(t)) add(eco, name, version, true);
    return { kind: 'code', packages: [...packages.values()], models: [...modelsIn(t, feed.models).keys()], odd };
  }
  if (/^\[(project|build-system|dependency-groups|tool\.[^\]]+)\]/m.test(t)) t = project(t).join('\n');
  else if (/^[{[]/.test(t)) {
    let j;
    try { j = JSON.parse(t); } catch { return { broken: true }; }
    let kind = 'json';
    const deno = j.npm ?? (j.version && !j.lockfileVersion ? j.packages?.npm : null);
    if (j.version && deno && typeof deno === 'object' && !j.name) {
      // A key may end with the packages it was resolved beside: name@1.2.3_other@4.5.6
      for (const k of Object.keys(deno)) { const m = /^((?:@[^/@]+\/)?[^@/]+)@([^_]+)/.exec(k); if (m) add('npm', m[1], m[2], true); }
      return { kind: 'lock', packages: [...packages.values()], models: [], odd };
    }
    if (Array.isArray(j.cells)) {
      for (const [eco, name, version] of notebook(t)) add(eco, name, version, true);
      return { kind: 'code', packages: [...packages.values()], models: [...modelsIn(t, feed.models).keys()], odd };
    }
    if (j.lockfileVersion || (j.packages && typeof j.packages === 'object' && '' in j.packages)) {
      kind = 'lock';
      for (const [at, p] of Object.entries(j.packages ?? {})) { const i = at.lastIndexOf('node_modules/'); if (i >= 0 && !p?.link) add('npm', p?.name ?? at.slice(i + 13), p?.version, true); }
      if (!j.packages) (function walk(d) { for (const [n, p] of Object.entries(d ?? {})) { add('npm', n, p?.version, true); walk(p?.dependencies); } })(j.dependencies);
    } else if (j._meta && (j.default || j.develop)) {
      kind = 'lock';
      for (const part of [j.default, j.develop]) for (const [n, p] of Object.entries(part ?? {})) add('PyPI', n, p?.version?.replace(/^==/, ''), true);
    } else {
      for (const part of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) for (const [n, spec] of Object.entries(j[part] && typeof j[part] === 'object' ? j[part] : {})) {
        const alias = /^npm:(@?[^@]+)@(.+)$/.exec(spec);
        kind = 'package'; add('npm', alias ? alias[1] : n, alias ? alias[2] : String(spec));
      }
      for (const s of Object.values(j.mcpServers ?? j.servers ?? {})) {
        const eco = /(^|[\\/])npx(\.cmd)?$/.test(s?.command ?? '') ? 'npm' : /(^|[\\/])uvx$/.test(s?.command ?? '') ? 'PyPI' : null, arg = eco && (s.args ?? []).find((a) => typeof a === 'string' && !a.startsWith('-'));
        const m = arg && /^(@?[^@=]+)(?:(?:@|==)(.+))?$/.exec(arg);
        if (m) { kind = 'mcp'; add(eco, m[1], eco === 'PyPI' && m[2] ? `==${m[2]}` : m[2]); }
      }
      (function strings(v) { if (typeof v === 'string') model(v); else if (v && typeof v === 'object') Object.values(v).forEach(strings); })(j);
    }
    return { kind, packages: [...packages.values()], models: [...models], odd };
  }
  for (let line of t.split('\n')) {
    line = line.replace(/(^|\s)#.*$/, '').replace(/\s+--hash.*$/, '').replace(/\\$/, '').trim().replace(/^[-*]\s+/, '').replace(/,$/, '').replace(/^(["'`])(.*)\1$/, '$2').trim();
    if (!line) continue;
    if (/^(-|https?:|git\+|\.{0,2}\/)/.test(line)) { odd.push(line); continue; }
    if (model(line)) continue;
    let m = /^([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*\(?((?:===?|>=|<=|~=|!=|>|<)[^;)]*)?\)?\s*(?:;.*)?$/.exec(line);
    if (m && (m[2] || /[[;]/.test(line))) { add('PyPI', m[1], m[2]?.trim()); continue; }
    m = /^((?:@[\w.~-]+\/)?[A-Za-z0-9_][\w.~-]*)(?:(?:@|\s+)([\^~]?v?\d[\w.+-]*))?$/.exec(line);
    if (m) {
      // The line does not say npm or PyPI, so both are looked at unless only one is followed.
      const npm = m[1].startsWith('@') || line.slice(1).includes('@'), both = ['npm', 'PyPI'].filter((e) => feed.known.has(`${e}:${normal(e, m[1])}`));
      for (const eco of npm ? ['npm'] : both.length ? both : ['npm']) add(eco, m[1], m[2] && (eco === 'PyPI' && /^\d/.test(m[2]) ? `==${m[2]}` : m[2]));
      continue;
    }
    const words = line.match(/[A-Za-z0-9][\w./-]*/g) ?? [];
    if (!words.filter(model).length) odd.push(line);
  }
  return { kind: 'lines', packages: [...packages.values()], models: [...models], odd };
}

/* ---- comparing ---- */

/** A version to move to that has none of the known holes, and any malicious releases at or above it. */
function safe(eco, fixed, all) {
  for (let n = 0; fixed && n < 50; n++) {
    const hits = all.map((a) => affects(eco, fixed, a)).filter((r) => r?.hit);
    if (!hits.length) break;
    const up = hits.map((r) => r.fixed).filter(Boolean).sort((a, b) => compare(eco, b, a))[0];
    if (!up) return { fixed: null, avoid: [] };
    fixed = up;
  }
  const bad = all.filter((a) => a.malicious).flatMap((a) => [...a.versions, ...a.ranges.flatMap((r) => [r.from, r.last])]).filter((v) => v && v !== '0');
  return { fixed, avoid: fixed ? [...new Set(bad)].filter((v) => compare(eco, v, fixed) >= 0) : [] };
}

export function run(input, feed, now = Date.now()) {
  const bad = [], maybe = [], clean = [], outside = [];
  for (const p of input.packages) {
    const key = `${p.eco}:${normal(p.eco, p.name)}`, all = feed.by.get(key) ?? [];
    if (!feed.known.has(key)) { outside.push(p.name); continue; }
    if (feed.dropped.has(key)) bad.push({ type: 'dropped', rank: 2.5, name: p.name, eco: p.eco, where: p.where, url: feed.dropped.get(key) });
    if (!all.length) { if (!feed.dropped.has(key)) clean.push(p.name); continue; }
    const can = p.exact ? (p.spec ? { exact: p.spec } : null) : allows(p.eco, p.spec), version = can?.exact;
    if (version && parse(p.eco, version)) {
      const hits = all.map((a) => ({ a, r: affects(p.eco, version, a) })), on = hits.filter((x) => x.r?.hit);
      if (on.length) {
        const list = on.map((x) => x.a).sort((a, b) => b.malicious - a.malicious || RANK[a.severity] - RANK[b.severity] || b.exploited - a.exploited);
        const top = on.map((x) => x.r.fixed).filter(Boolean).sort((a, b) => compare(p.eco, b, a))[0];
        bad.push({ type: 'hole', rank: list[0].malicious ? -1 : list.some((a) => a.exploited) ? -0.5 : RANK[list[0].severity], name: p.name, eco: p.eco, version, where: p.where, list, ...safe(p.eco, top ?? null, all) });
      } else if (hits.some((x) => x.r === null)) maybe.push({ name: p.name, eco: p.eco, where: p.where, spec: p.spec, n: hits.filter((x) => x.r === null).length });
      else clean.push(`${p.name} ${version}`);
      continue;
    }
    const near = can?.spans ? all.filter((a) => can.spans.some((s) => touches(p.eco, a, s))) : all;
    if (near.length) maybe.push({ name: p.name, eco: p.eco, where: p.where, spec: p.spec, n: near.length, malicious: near.some((a) => a.malicious) }); else clean.push(`${p.name} ${p.spec}`);
  }
  const today = Date.parse(new Date(now).toISOString().slice(0, 10));
  for (const id of input.models) { const m = feed.models.get(id), left = Math.round((Date.parse(m.date) - today) / 864e5); bad.push({ type: 'model', rank: left < 0 ? 0 : left <= 30 ? 0.5 : left <= 90 ? 2 : 3.5, ...m, left, where: input.at?.get(id) }); }
  bad.sort((a, b) => a.rank - b.rank);
  return { bad, maybe, clean, outside: [...new Set(outside)], odd: input.odd };
}
