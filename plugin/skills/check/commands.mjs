// What commands and import addresses name: `pip install x==1.2.3` in a Dockerfile, or
// `import "npm:x@1.2.3"`. Commands are only read here, never run.
import path from 'node:path';

export const exact = (v) => (/^[=v]*\d+(\.\d+)*[\w.+-]*$/.test(v ?? '') ? v.replace(/^[=v]+/, '') : null);
/** npm reads "5" or "5.1" as a range, so only a whole version says which one is used. */
export const pinned = (v) => (/^[=v]*\d+\.\d+\.\d+/.test(v ?? '') ? exact(v) : null);

export function requirements(s) {
  return s.replace(/\\\r?\n/g, ' ').split(/\r?\n/).flatMap((l) => {
    const m = /^\s*([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*([^;#]*)/.exec(l);
    if (!m || /^\s*(#|-|git\+|https?:)/.test(l)) return [];
    const pin = /^===?\s*([^\s,]+)\s*(--hash.*)?$/.exec(m[2].trim());
    return /^([=<>~!@]|--hash|$)/.test(m[2].trim()) ? [['PyPI', m[1], pin && exact(pin[1])]] : [];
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
  return m ? [eco, m[1], (eco === 'npm' ? pinned : exact)(m[2])] : null;
}

/** Packages imported by address: Deno's npm: names, and the sites that serve npm packages to pages. */
export function addressed(s) {
  const out = [];
  for (const line of s.split('\n')) {
    if (line.length > 5000 || /^\s*(\/\/|\*|\/\*|#|<!--)/.test(line)) continue;
    for (const m of line.matchAll(/["'`](?:npm:\/?|https:\/\/(?:esm\.sh\/(?:v\d+\/|stable\/)?(?!gh\/|jsr\/|pr\/)|cdn\.jsdelivr\.net\/npm\/|(?:www\.)?unpkg\.com\/|esm\.run\/|cdn\.skypack\.dev\/))((?:@[\w.~-]+\/)?[a-z0-9_~][\w.~-]*)(?:@([^"'`/?#\s]+))?[^"'`\s]*["'`]/gi)) out.push(['npm', m[1], pinned(m[2])]);
  }
  return out;
}

// A shell line as its commands, each a list of words. Quotes hold a word together; a comment ends the line.
function commands(line) {
  const out = [[]];
  for (const [, word, stop, note] of line.matchAll(/((?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s"';&|#]|(?<=\S)#)+)|([;&|]+)|(#.*$)|\s+|./g)) {
    if (note) break;
    if (stop) out.push([]); else if (word) out.at(-1).push(word.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'/g, (_, a, b) => a ?? b));
  }
  return out;
}

const PIP = /^(-r|--requirement|-c|--constraint|-e|--editable|-i|--index-url|--extra-index-url|--default-index|--index|-f|--find-links|-t|--target|--prefix|--platform|--python|-p|--python-version|--timeout|--retries|--trusted-host|--group|-G|--extra|-E|--source)$/;
const NPM = /^(--prefix|-C|--dir|--cwd|--registry|--workspace|--filter|-F|--tag|--cache|--userconfig|--loglevel)$/;

/** The words of `args` that are not flags or a flag's value. */
const plain = (args, takes) => args.filter((a, i) => !a.startsWith('-') && !takes.test(args[i - 1] ?? '')).slice(0, 200);

/** What one command installs or runs: [eco, name, version | null, 'run' when it is run and not installed]. */
function command(words) {
  for (let i = 0; i < words.length; i++) {
    const tool = path.posix.basename(words[i]).replace(/^pip3(\.\d+)?$/, 'pip'), rest = words.slice(i + 1);
    if (/^-l?c$/.test(words[i]) && /^(ba|z|da)?sh$/.test(path.posix.basename(words[i - 1] ?? ''))) return installs(words[i + 1] ?? '');
    if (/^(echo|printf|apt|apt-get|apk|yum|dnf|brew)$/.test(tool)) return [];
    if (!/^(pip|uv|uvx|pipx|poetry|pdm|npm|npx|pnpm|yarn|bun|bunx)$/.test(tool)) continue;
    const ran = serverPackage({ command: tool, args: rest });
    if (ran) return [[...ran, 'run']];
    const js = /^(npm|pnpm|yarn|bun)$/.test(tool), said = plain(rest, js ? NPM : PIP);
    let verb = said.shift();
    if ((tool === 'yarn' && verb === 'global') || (tool === 'uv' && /^(pip|tool)$/.test(verb))) verb = said.shift();
    if (!/^(add|install|i)$/.test(verb ?? '')) return [];
    const end = said.findIndex((w) => /^\d*[<>]/.test(w)), names = end < 0 ? said : said.slice(0, end);
    if (!js) return names.filter((w) => !/[/\\$]/.test(w.split(/[=<>~!@[]/)[0])).flatMap(requirements);
    return names.flatMap((w) => { const m = /^((?:@[\w.~-]+\/)?[a-z0-9_~][\w.~-]*)(?:@([^\s/:]+))?$/i.exec(w); return m ? [['npm', m[1], pinned(m[2])]] : []; });
  }
  return [];
}

/** Every package that a script, a Dockerfile or a workflow installs or runs by name. */
export function installs(s) {
  return s.split(/\r?\n/).filter((l) => !/^\s*(#|-?\s*name:)/.test(l)).join('\n').replace(/\\\n/g, ' ').split('\n').flatMap((line) => {
    if (line.length > 20_000) return [];
    const list = /^\s*(?:RUN|CMD|ENTRYPOINT)\s+(\[.*\])\s*$/i.exec(line);
    if (list) try { return command(JSON.parse(list[1]).map(String)); } catch { return []; }
    return commands(line.replace(/^(\s*(?:-\s+)?(?:\w+:\s+)?)(["'])(.*)\2\s*$/, '$1$3')).flatMap(command);
  });
}

/** The install lines of a notebook's code cells: `!pip install x` and `%pip install x`. */
export function notebook(s) {
  let cells;
  try { cells = JSON.parse(s).cells; } catch { return []; }
  return (Array.isArray(cells) ? cells : []).filter((c) => c?.cell_type === 'code').flatMap((c) => installs([c.source ?? ''].flat().join('').split('\n').filter((l) => /^\s*[!%]/.test(l)).map((l) => l.replace(/^\s*[!%]+/, '')).join('\n')));
}
