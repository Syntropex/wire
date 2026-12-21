// What a project uses, read from its own files. Nothing here leaves the computer, no setting's value
// is read, and .env files are never opened.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { normal } from './versions.mjs';

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'vendor', 'venv', '.venv', 'env', '__pycache__', '.next', 'target', 'coverage', '.tox', '.cache', 'site-packages']);
const CODE = /\.(m?[jt]sx?|cjs|cts|mts|py|ipynb|go|rb|java|kt|php|rs|cs|swift|vue|svelte|astro|json|ya?ml|toml)$/i;
const LOCKS = /(^|[-.])lock(\.|$)|^package-lock\.json$|^npm-shrinkwrap\.json$|^pnpm-lock\.yaml$/i;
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
const exact = (v) => (/^[=v]*\d+(\.\d+)*[\w.+-]*$/.test(v ?? '') ? v.replace(/^[=v]+/, '') : null);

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
READ['npm-shrinkwrap.json'] = READ['package-lock.json'];
READ['poetry.lock'] = READ['pdm.lock'] = READ['uv.lock'];

export function requirements(s) {
  return s.replace(/\\\r?\n/g, ' ').split(/\r?\n/).flatMap((l) => {
    const m = /^\s*([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*([^;#]*)/.exec(l);
    if (!m || /^\s*(#|-|git\+|https?:)/.test(l)) return [];
    const pin = /^===?\s*([^\s,]+)\s*(--hash.*)?$/.exec(m[2].trim());
    return /^([=<>~!@]|--hash|$)/.test(m[2].trim()) ? [['PyPI', m[1], pin && exact(pin[1])]] : [];
  });
}

function manifest(file, s) {
  const dir = path.dirname(file), j = json(s);
  if (!j) return [];
  return Object.entries({ ...j.dependencies, ...j.devDependencies, ...j.optionalDependencies }).map(([name, want]) => {
    const real = /^npm:((?:@[^/@]+\/)?[^@]+)/.exec(want)?.[1] ?? name;
    for (let d = dir; ; d = path.dirname(d)) {
      const installed = json(text(path.join(d, 'node_modules', name, 'package.json'), 1e6) ?? '')?.version;
      if (installed) return ['npm', real, installed];
      if (d === path.dirname(d)) return ['npm', real, exact(want)];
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

/** The package an MCP server's command runs, or null (a local file, Docker, a web address). */
export function serverPackage(server) {
  let args = [server?.command, ...(server?.args ?? [])].filter((a) => typeof a === 'string');
  if (/^cmd(\.exe)?$/i.test(args[0] ?? '') && /^\/c$/i.test(args[1] ?? '')) args = args.slice(2);
  const run = path.basename((args.shift() ?? '').replace(/\\/g, '/')).replace(/\.(cmd|exe)$/i, '');
  let eco;
  if (run === 'npx' || run === 'bunx') eco = 'npm';
  else if (['pnpm', 'yarn'].includes(run) && args[0] === 'dlx') { eco = 'npm'; args.shift(); }
  else if (run === 'npm' && ['exec', 'x'].includes(args[0])) { eco = 'npm'; args.shift(); }
  else if (run === 'bun' && args[0] === 'x') { eco = 'npm'; args.shift(); }
  else if (run === 'uvx') eco = 'PyPI';
  else if (run === 'uv' && args[0] === 'tool' && args[1] === 'run') { eco = 'PyPI'; args.splice(0, 2); }
  else if (run === 'pipx' && args[0] === 'run') { eco = 'PyPI'; args.shift(); }
  else return null;
  const named = eco === 'npm' ? /^(-p|--package)$/ : /^(--from|--spec)$/, takes = /^(--python|-p|--with|--index-url|--registry|-c|--call)$/;
  let spec = null;
  for (let i = 0; i < args.length && !spec; i++) {
    if (named.test(args[i])) spec = args[i + 1];
    else if (/^(--package|--from|--spec)=/.test(args[i])) spec = args[i].split('=').slice(1).join('=');
    else if (takes.test(args[i])) i++;
    else if (!args[i].startsWith('-')) spec = args[i];
  }
  const m = eco === 'npm' ? /^((?:@[\w.~-]+\/)?[\w~-][\w.~-]*)(?:@(.+))?$/.exec(spec ?? '') : /^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?(?:(?:==|@)(.+))?$/.exec(spec ?? '');
  return m ? [eco, m[1], exact(m[2])] : null;
}

const serversIn = (j) => Object.entries({ ...j?.mcpServers, ...j?.servers, ...j?.mcp?.servers });

function mcp(root, files, home) {
  const out = [];
  const add = (file, list) => { for (const [label, server] of list) { const p = serverPackage(server); if (p) out.push({ eco: p[0], name: p[1], version: p[2], where: file, server: String(label).slice(0, 60) }); } };
  for (const f of files) if (/(^|\/)(\.mcp\.json|\.(cursor|vscode|gemini|roo|kiro)\/(mcp|settings)\.json|opencode\.json|claude_desktop_config\.json)$/.test(f.replace(/\\/g, '/'))) add(path.relative(root, f), serversIn(loose(text(f, 1e6) ?? '')));
  if (home) {
    const own = json(text(path.join(home, '.claude.json'), 50e6) ?? '');
    add('~/.claude.json', serversIn(own));
    add('~/.claude.json', serversIn(own?.projects?.[root]));
    for (const f of ['.cursor/mcp.json', '.gemini/settings.json', '.codeium/windsurf/mcp_config.json']) add(`~/${f}`, serversIn(loose(text(path.join(home, f), 1e6) ?? '')));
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
  const packages = new Map(), uses = [], unread = [];
  const add = (file, list) => {
    for (const [eco, name, version] of list) {
      if (typeof name !== 'string') continue;
      const key = `${eco}:${normal(eco, name)}@${version ?? '?'}`;
      if (!packages.has(key)) packages.set(key, { eco, name, version: version ?? null, where: path.relative(root, file) });
    }
  };
  const locked = new Set(files.filter((f) => READ[path.basename(f)]).map((f) => path.dirname(f)));
  // A workspace keeps its one lock file at the top, so a folder is covered by any folder above it.
  const covered = (file, eco) => { for (let d = path.dirname(file); ; d = path.dirname(d)) { if (locked.has(d) && files.some((f) => path.dirname(f) === d && READ[path.basename(f)] && /^(package-lock|npm-shr|pnpm|yarn|bun)/.test(path.basename(f)) === (eco === 'npm'))) return true; if (d === root || d === path.dirname(d)) return false; } };
  for (const f of files) {
    const base = path.basename(f), rel = path.relative(root, f);
    if (READ[base]) {
      const s = text(f, LIMIT.lock), list = s && READ[base](s);
      if (list) add(f, list); else unread.push(rel);
    } else if (base === 'bun.lockb') unread.push(rel);
    else if (base === 'package.json' && !covered(f, 'npm')) add(f, manifest(f, text(f, 2e6) ?? ''));
    else if (/^requirements.*\.(txt|in)$/i.test(base)) add(f, requirements(text(f, 2e6) ?? ''));
    else if (base === 'pyproject.toml' && !covered(f, 'PyPI')) add(f, pyproject(text(f, 2e6) ?? ''));
    if (models.size && CODE.test(base) && !LOCKS.test(base)) {
      const s = text(f, LIMIT.code);
      if (s) for (const m of modelsIn(s, models)) uses.push({ ...m, where: rel });
    }
  }
  return { packages: [...packages.values()], servers: mcp(root, files, home), models: uses, unread, cut };
}
