// What a project uses, read from its own files. Nothing here leaves the computer, no setting's value
// is read, and .env files are never opened.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { normal } from './versions.mjs';
import { addressed, exact, installs, notebook, pinned, requirements, serverPackage } from './commands.mjs';

export { requirements, serverPackage };

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'vendor', 'venv', '.venv', 'env', '__pycache__', '.next', 'target', 'coverage', '.tox', '.cache', 'site-packages']);
const CODE = /\.(m?[jt]sx?|cjs|cts|mts|py|ipynb|go|rb|java|kt|php|rs|cs|swift|vue|svelte|astro|json|ya?ml|toml)$/i;
const LOCKS = /(^|[-.])lock(\.|$)|^package-lock\.json$|^npm-shrinkwrap\.json$|^pnpm-lock\.yaml$/i;
const SHELL = /^(Dockerfile|Containerfile)([.-].+)?$|\.(Dockerfile|sh|bash)$|^\.gitlab-ci\.yml$/i;
const WORKFLOW = /(^|\/)(\.github\/(workflows|actions)|\.circleci)\/.*\.ya?ml$/;
const REQUIREMENTS = /(^|\/)requirements\/[^/]+\.(txt|in)$|(^|[/._-])requirements[^/]*\.(txt|in)$/i;
// Files beside the app: its tests, documents and examples, and the forms people fill in on GitHub.
const BESIDE = /(^|\/)(tests?|__tests__|testdata|fixtures?|specs?|e2e|docs?|examples?|samples?|ISSUE_TEMPLATE)\/|(^|\/)(test_[^/]*|conftest)\.py$|[._](test|spec)\.\w+$/i;
export const beside = (file) => BESIDE.test(file.replace(/\\/g, '/'));
const LIMIT = { files: 8000, depth: 8, code: 512 * 1024, lock: 40 * 1024 * 1024 };

export function walk(root) {
  const files = [];
  let cut = false;
  const go = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (files.length >= LIMIT.files) { cut = true; return; }
      if (e.isDirectory()) {
        if (SKIP.has(e.name)) continue;
        if (depth >= LIMIT.depth) cut = true; else go(path.join(dir, e.name), depth + 1);
      } else if (e.isFile() && !e.name.startsWith('.env')) files.push(path.join(dir, e.name));
    }
  };
  go(root, 0);
  return { files, cut };
}

const text = (file, limit) => { try { return fs.statSync(file).size > limit ? null : fs.readFileSync(file, 'utf8'); } catch { return null; } };
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
/** JSON that may carry comments and trailing commas, as editors' settings do. */
const loose = (s) => json(s) ?? json(s.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, str) => str ?? '').replace(/,(\s*[}\]])/g, '$1'));

// Each reader returns [eco, name, version | null]; null means the file does not say which version.
const READ = {
  'package-lock.json'(s) {
    const j = json(s), out = [];
    if (!j) return null;
    for (const [key, p] of Object.entries(j.packages ?? {})) if (key.includes('node_modules/') && p.version && !p.link) out.push(['npm', p.name ?? key.split('node_modules/').pop(), p.version]);
    const old = (deps) => { for (const [name, d] of Object.entries(deps ?? {})) { out.push(['npm', name, d.version]); old(d.dependencies); } };
    if (!j.packages) old(j.dependencies);
    return out;
  },
  'pnpm-lock.yaml': (s) => [...s.matchAll(/^ {2}['"]?\/?((?:@[^/@\s'"]+\/)?[^@/\s'":]+)[@/](\d[^\s'"(_:]*)/gm)].map((m) => ['npm', m[1], m[2]]),
  'yarn.lock': (s) => [...s.matchAll(/^"?((?:@[^/@\s"]+\/)?[^@\s"]+)@[^\n]*:\n(?: {2}[^\n]*\n)*? {2}version:? "?([^"\n]+)"?/gm)].map((m) => ['npm', m[1], m[2].trim()]),
  'bun.lock': (s) => [...s.matchAll(/\[\s*"((?:@[^/"]+\/)?[^@"]+)@(\d[^"]*)"/g)].map((m) => ['npm', m[1], m[2]]),
  'uv.lock': (s) => [...s.matchAll(/^\[\[package\]\]\r?\nname = "([^"]+)"\r?\nversion = "([^"]+)"/gm)].map((m) => ['PyPI', m[1], m[2]]),
  'Pipfile.lock'(s) {
    const j = json(s);
    return j && ['default', 'develop'].flatMap((k) => Object.entries(j[k] ?? {}).map(([name, d]) => ['PyPI', name, exact(d.version)]));
  },
};
READ['deno.lock'] = (s) => {
  const j = json(s);
  // A key may end with the packages it was resolved beside: name@1.2.3_other@4.5.6
  return j && Object.keys(j.npm ?? j.packages?.npm ?? {}).map((k) => /^((?:@[^/@]+\/)?[^@/]+)@([^_]+)/.exec(k)).filter(Boolean).map((m) => ['npm', m[1], m[2]]);
};
READ['npm-shrinkwrap.json'] = READ['package-lock.json'];
READ['poetry.lock'] = READ['pdm.lock'] = READ['uv.lock'];

function manifest(file, s) {
  const dir = path.dirname(file), j = json(s);
  if (!j) return [];
  return Object.entries({ ...j.dependencies, ...j.devDependencies, ...j.optionalDependencies }).map(([name, want]) => {
    const real = /^npm:((?:@[^/@]+\/)?[^@]+)/.exec(want)?.[1] ?? name;
    for (let d = dir; ; d = path.dirname(d)) {
      const installed = json(text(path.join(d, 'node_modules', name, 'package.json'), 1e6) ?? '')?.version;
      if (installed) return ['npm', real, installed];
      if (d === path.dirname(d)) return ['npm', real, pinned(want)];
    }
  });
}

function pyproject(s) {
  return s.split(/^(?=\[)/m).flatMap((part) => {
    const head = /^\[+([^\]]+)\]+/.exec(part)?.[1].trim() ?? '';
    // Poetry writes name = "^1.2", one to a line; its versions are ranges, so none is certain.
    if (/^tool\.poetry\.(group\.[\w-]+\.)?(dev-)?dependencies$/.test(head)) return [...part.matchAll(/^([A-Za-z0-9][\w.-]*)\s*=/gm)].filter((m) => m[1] !== 'python').map((m) => ['PyPI', m[1], null]);
    const lists = head === 'project' ? /^(dependencies)\s*=\s*\[((?:[^\]"']|"[^"\n]*"|'[^'\n]*')*)\]/gm : /^(project\.optional-dependencies|dependency-groups)$/.test(head) ? /^([\w.-]+)\s*=\s*\[((?:[^\]"']|"[^"\n]*"|'[^'\n]*')*)\]/gm : null;
    return lists ? [...part.matchAll(lists)].flatMap((m) => [...m[2].matchAll(/["']([^"'\n]+)["']/g)].flatMap((d) => requirements(d[1]))) : [];
  });
}

/** The MCP servers in Codex's config.toml: only each one's command and args are looked at. */
export function codexServers(s) {
  const out = [];
  let at = null, listing = false;
  for (const line of s.split('\n')) {
    if (line.length > 5000) continue;
    const table = listing ? null : /^\s*\[/.test(line) && (/^\s*\[mcp_servers\.(?:"([^"]+)"|'([^']+)'|([\w-]+))\]/.exec(line) ?? []);
    if (table) { at = table[0] ? { command: '', args: [] } : null; if (at) out.push([table[1] ?? table[2] ?? table[3], at]); continue; }
    const key = listing ? 'args' : /^\s*(command|args)\s*=/.exec(line)?.[1];
    if (!at || !key) continue;
    // One pass over the line: a string, the end of the list, or a comment, which ends the line.
    for (const [whole, a, b] of (listing ? line : line.slice(line.indexOf('=') + 1)).matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|[[\]]|#.*$/g)) {
      if (whole[0] === '#') break;
      if (whole === '[') listing = true; else if (whole === ']') { listing = false; break; } else if (key === 'command') { at.command = a ?? b; break; } else at.args.push(a ?? b);
    }
  }
  return out;
}

const serversIn = (j) => Object.entries({ ...j?.mcpServers, ...j?.servers, ...j?.mcp?.servers });

function mcp(root, files, home) {
  const out = [];
  const add = (file, list) => { for (const [label, server] of list) { const p = serverPackage(server); if (p) out.push({ eco: p[0], name: p[1], version: p[2], where: file, server: String(label).slice(0, 60) }); } };
  for (const f of files) if (/(^|\/)(\.mcp\.json|\.(cursor|vscode|gemini|roo|kiro)\/(mcp|settings)\.json|\.agents\/mcp_config\.json|opencode\.json|claude_desktop_config\.json)$/.test(f.replace(/\\/g, '/'))) add(path.relative(root, f), serversIn(loose(text(f, 1e6) ?? '')));
  for (const f of files) if (/(^|\/)\.codex\/config\.toml$/.test(f.replace(/\\/g, '/'))) add(path.relative(root, f), codexServers(text(f, 1e6) ?? ''));
  if (home) {
    add('~/.codex/config.toml', codexServers(text(path.join(home, '.codex/config.toml'), 1e6) ?? ''));
    const own = json(text(path.join(home, '.claude.json'), 50e6) ?? '');
    add('~/.claude.json', serversIn(own));
    add('~/.claude.json', serversIn(own?.projects?.[root]));
    for (const f of ['.cursor/mcp.json', '.gemini/settings.json', '.gemini/config/mcp_config.json', '.codeium/windsurf/mcp_config.json']) add(`~/${f}`, serversIn(loose(text(path.join(home, f), 1e6) ?? '')));
  }
  return out;
}

/** Model names the code asks for: a whole quoted string, or a whole value in YAML or TOML. */
export function modelsIn(s, known) {
  const out = [];
  s.split('\n').forEach((line, i) => {
    if (line.length > 2000) return;
    const said = [...line.matchAll(/(["'`])([^"'`\s]{2,100})\1/g)].map((m) => m[2]);
    const value = /^\s*-?\s*[\w.-]*model[\w.-]*\s*[:=]\s*([\w./:-]+)\s*(#.*)?$/i.exec(line);
    if (value) said.push(value[1]);
    for (const v of said) {
      const id = known.has(v) ? v : v.split('/').pop();
      // A short name such as "o3" could be anything, so it counts only on a line about a model.
      if (known.has(id) && ((id.length >= 6 && /\d/.test(id)) || /model|engine|deployment/i.test(line))) out.push({ id, line: i + 1 });
    }
  });
  return out;
}

/** Everything the check compares. `models` is the set of model names worth looking for. */
export function inspect(root, { models = new Set(), home = os.homedir() } = {}) {
  root = path.resolve(root);
  const { files, cut } = walk(root);
  const packages = new Map(), uses = [], unread = [], loose = [];
  const add = (file, list) => {
    for (const [eco, name, version] of list) {
      if (typeof name !== 'string') continue;
      const key = `${eco}:${normal(eco, name)}@${version ?? '?'}`;
      if (!packages.has(key)) packages.set(key, { eco, name, version: version ?? null, where: path.relative(root, file) });
    }
  };
  // A workspace keeps its one lock file at the top, so a folder is covered by any folder above it.
  // Deno's lock file is for its own imports, so it covers neither package.json nor pyproject.toml.
  const above = (file, places) => { for (let d = path.dirname(file); ; d = path.dirname(d)) { if (places.has(d)) return true; if (d === root || d === path.dirname(d)) return false; } };
  const locks = { npm: new Set(), PyPI: new Set() };
  for (const f of files) { const base = path.basename(f); if (READ[base] && base !== 'deno.lock') locks[/^(package-lock|npm-shr|pnpm|yarn|bun)/.test(base) ? 'npm' : 'PyPI'].add(path.dirname(f)); }
  const named = (list) => new Set(list.map(([eco, name]) => `${eco}:${normal(eco, name)}`));
  const deno = new Map(), npm = new Set();
  for (const f of files) {
    const base = path.basename(f), rel = path.relative(root, f), slashed = rel.replace(/\\/g, '/');
    if (READ[base]) {
      const s = text(f, LIMIT.lock), list = s && READ[base](s);
      if (list) add(f, list); else unread.push(rel);
      if (list && base === 'deno.lock') deno.set(path.dirname(f), named(list)); else if (list && locks.npm.has(path.dirname(f))) for (const n of named(list)) npm.add(n);
      continue;
    }
    if (base === 'bun.lockb') unread.push(rel);
    else if (base === 'package.json' && !above(f, locks.npm)) add(f, manifest(f, text(f, 2e6) ?? ''));
    else if (REQUIREMENTS.test(slashed)) add(f, requirements(text(f, 2e6) ?? ''));
    else if (base === 'pyproject.toml' && !above(f, locks.PyPI)) add(f, pyproject(text(f, 2e6) ?? ''));
    const commands = SHELL.test(base) || WORKFLOW.test(slashed), page = /\.(html?|jsonc)$/i.test(base);
    if (!commands && !page && (!CODE.test(base) || LOCKS.test(base))) continue;
    const s = text(f, LIMIT.code);
    if (!s) continue;
    if (models.size && CODE.test(base)) for (const m of modelsIn(s, models)) uses.push({ ...m, where: rel });
    if (commands) loose.push(...installs(s).map((p) => [f, p]));
    else if (/\.ipynb$/i.test(base)) loose.push(...notebook(s).map((p) => [f, p]));
    else if (base !== 'package.json' && (page || /\.(m?[jt]sx?|cjs|cts|mts|vue|svelte|astro|json)$/i.test(base))) loose.push(...addressed(s).map((p) => [f, [...p, 'import']]));
  }
  // With no version written, npx runs the project's own copy and Deno the one in its lock file, and
  // those are in the list already.
  for (const [f, p] of loose) {
    const key = `${p[0]}:${normal(p[0], p[1])}`, known = p[3] === 'run' ? npm.has(key) : p[3] === 'import' && [...deno].some(([dir, names]) => names.has(key) && !path.relative(dir, f).startsWith('..'));
    if (p[2] || !known) add(f, [p]);
  }
  return { packages: [...packages.values()], servers: mcp(root, files, home), models: uses, unread, cut };
}
