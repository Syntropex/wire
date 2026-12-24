// The home page: the wire, what hangs on it, and the check of a person's own files.
import { toy } from './toy.js';
import { SKIP, file, follow, join, open, read, run, wanted } from './check.js';
import { pieces } from './pieces.js';

const $ = (s) => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

/* ---- the wire ---- */
const told = make('p', 'sr'); told.setAttribute('role', 'status'); $('#toy').append(told); $('.ctl').hidden = false;
const say = (t) => { told.textContent = t; };
const line = toy({ box: $('#toy'), svg: $('#line'), chat: $('#chat'), shakeButton: $('#shake'), soundButton: $('#sound'), still, told: say });
const news = () => line.hang(JSON.parse($('#toy').dataset.line), { on: () => document.querySelectorAll('#urgent .first > li'), words: 'The bad ones fell off. A lineworker hung up what to use instead.' });

let w = 0, tall = 0;
const fit = () => { const b = $('#toy'); if (b.clientWidth !== w || Math.abs(b.clientHeight - tall) > 1) { w = b.clientWidth; tall = b.clientHeight; line.size(); } };
news(); fit(); new ResizeObserver(fit).observe($('#toy')); document.fonts?.load('800 16px Anybody').catch(() => {}).then(() => { w = 0; fit(); setTimeout(line.hello, 350); });

/* ---- the check ---- */
let feed = null, loading = null, servers = null;
const get = (name) => fetch(`/v1/${name}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
// Only asked for when something is not among the tools, to say whether it is a published MCP package.
const known = () => (servers ??= get('servers').then((j) => follow(feed, j.packages)).catch(() => { servers = null; }));
const load = () => (loading ??= get('check').then((j) => (feed = open(j))).catch((e) => { loading = null; throw e; }));
// The list is fetched when someone reaches for the controls, so a visit that only reads the news stays small.
for (const n of ['pointerenter', 'focusin']) $('.yours').addEventListener(n, () => { load().catch(() => {}); }, { once: true });

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const source = (url, text = 'Source') => { const a = make('a', '', text); a.href = url; return a; };
const few = (l, n = 12) => (l.length > n ? `${l.slice(0, n).join(', ')} and ${l.length - n} more` : l.join(', '));

/** What is wrong, and what to do, as plain words. */
function words(b) {
  if (b.type === 'model') {
    const when = b.left < 0 ? `was shut down on ${day(b.date)}` : b.left === 0 ? 'shuts down today' : `shuts down in ${many(b.left, 'day')}, on ${day(b.date)}`;
    return { name: b.id, what: `This model ${when}, on ${b.provider}'s API.`, fix: b.replacements.length ? `${b.provider} suggests ${b.replacements.join(' or ')}.` : 'Its page lists what to use.', url: b.url };
  }
  if (b.type === 'dropped') return { name: b.name, what: 'Its makers marked it as no longer maintained. It will get no security fixes.', fix: 'Look for a replacement.', url: b.url };
  const worst = b.list[0], not = b.avoid.length ? ` Do not install ${b.avoid.slice(0, 5).join(', ')}, ${b.avoid.length === 1 ? 'a malicious release' : 'malicious releases'}.` : '';
  const what = worst.malicious ? `This release has malicious code in it${b.list.some((a) => !a.malicious) ? `, and ${many(b.list.filter((a) => !a.malicious).length, 'other known problem')}` : ''}.` : b.list.length === 1 ? `One known problem: ${worst.kind} (${worst.severity}).` : `${b.list.length} known problems, the worst ${worst.kind} (${worst.severity}).`;
  const fix = worst.malicious ? `Remove it, and change any passwords and keys that computer could reach.${b.fixed ? ` If you still need it, use ${b.fixed} or later.${not}` : ''}` : b.fixed ? `Update to ${b.fixed} or later.${not}` : 'No version without a known hole is listed yet.';
  return { name: `${b.name} ${b.version}`, what: `${what}${!worst.malicious && b.list.some((a) => a.exploited) ? ' Attackers are using at least one of them.' : ''}`, fix, url: worst.url };
}
const unsure = (m) => ({ name: `${m.name}${m.spec ? ` ${m.spec}` : ''}`, what: `${m.spec ? `Can't tell which version you have. ${many(m.n, 'known problem touches', 'known problems touch')} versions this allows` : `No version is written down. ${many(m.n, 'known problem is', 'known problems are')} listed for some versions`}${m.malicious ? ', a malicious release among them' : ''}.`, fix: m.eco === 'npm' ? 'Add your package-lock.json to be sure.' : 'Add your lock file, or the exact version as pip freeze prints it.' });
const card = (t, where, cls = '') => make('li', cls, make('b', '', t.name), make('p', '', t.what), make('p', 'act', t.fix), make('p', 'd', make('span', '', where ? `In ${where}` : ''), t.url ? source(t.url) : ''));

const show = (...kids) => { const at = $('#mine'); at.hidden = false; at.replaceChildren(...kids); };
const head = (title, ...rest) => { const t = make('h2', '', title), back = make('button', 'link', 'Back to today’s news'); t.id = 'mine-t'; back.type = 'button'; back.addEventListener('click', () => { turn++; $('#mine').hidden = true; $('#mine').replaceChildren(); news(); $('#sample').focus({ preventScroll: true }); }); say([title, ...rest].join('. ')); return [make('div', 'top', t, back), ...rest.map((r) => make('p', 'note', r))]; };
const none = (title, why) => { show(...head(title, why)); $('#mine').scrollIntoView({ block: 'nearest' }); };

/** `inputs` are { name, text }; without a name it was pasted. `skipped` are files that could not be opened. */
let turn = 0;
async function check(inputs, { example = false, skipped = [], cut = false } = {}) {
  const mine = ++turn;
  if (!inputs.some((i) => i.text.trim())) return none('Nothing to check yet', skipped.length ? `Not opened: ${few(skipped, 5)}.` : 'Paste a list, open a file, or try the made-up one.');
  if (!feed) { show(make('p', 'note', 'Fetching Wire’s list.')); try { await load(); } catch { return none('Not checked', 'Wire’s list did not load, so nothing was compared. Try again.'); } }
  if (mine !== turn) return;
  const reads = inputs.map((i) => ({ i, r: i.name ? file(i.name, i.text, feed) : read(i.text, feed) })), broken = reads.filter((x) => x.r.broken);
  if (broken.length === reads.length) return none('Not checked', 'That starts like JSON but does not read as JSON, so nothing was compared. Use the whole file.');
  const got = join(reads.filter((x) => !x.r.broken).map(({ r }) => ({ ...r, at: r.at ?? new Map(r.models.map((id) => [id, ''])) })));
  if (!got.packages.length && !got.models.length) return none('Nothing read', inputs.length > 1 ? 'No package or ending model was found in those files.' : 'No package or ending model was found in that. One per line works, like litellm==1.82.8 or gpt-4o.');
  let r = run(got, feed);
  if (r.outside.length) { await known(); if (mine !== turn) return; r = run(got, feed); }
  const isModel = (n) => /^(gpt|claude|gemini|o\d|text-embedding|whisper|tts)(-|$)/i.test(n), alive = r.outside.filter(isModel); r.outside = r.outside.filter((n) => !isModel(n));
  const nBad = r.bad.length, compared = r.clean.length + r.maybe.length + nBad + alive.length, files = inputs.filter((i) => i.name), from = example ? 'This made-up project was' : files.length === 1 ? `${files[0].name} was` : files.length ? `${files.length} files were` : 'Your list was';
  const kids = head(nBad ? `${many(nBad, 'thing')} to take down` : r.maybe.length ? 'Nothing certain, some to look at' : compared ? 'Nothing Wire knows about matches' : 'Nothing here to compare',
    ...(nBad || r.maybe.length ? [] : [compared ? 'That is not the same as safe. It means that no hole, malicious release or shutdown on Wire’s list names what you have.' : 'Wire follows AI tools and published MCP packages. It follows none of these, so it knows nothing about them either way.']));
  if (Date.now() - Date.parse(feed.updated) > feed.staleAfterHours * 36e5) kids.push(make('p', 'late', `Wire’s list has not been updated for more than ${feed.staleAfterHours} hours, so something newer may be missing.`));
  if (feed.missing.length) kids.push(make('p', 'late', `These sources could not be read last time, so what they say may be older: ${feed.missing.join(', ')}.`));
  const many_ = r.bad.slice(0, 60), list = make('ul', 'first', ...many_.map((b) => card(words(b), b.where)), ...r.maybe.slice(0, 40).map((m) => card(unsure(m), m.where, 'maybe')));
  if (list.children.length) kids.push(list);
  if (nBad > 60 || r.maybe.length > 40) kids.push(make('p', 'note', `Showing ${list.children.length} of ${nBad + r.maybe.length}. The daily check lists them all.`));
  if (nBad) {
    const text = `Wire (wire.syntropex.tech) compared my project with its public list and found this. Look at each one in the project, tell me what you would change, and change nothing until I say so.\n\n${r.bad.map((b, n) => { const t = words(b); return `${n + 1}. ${t.name}${b.where ? `, in ${b.where}` : ''}: ${t.what} ${t.fix} ${t.url}`; }).join('\n')}\n`;
    const take = make('button', 'btn', 'Copy this for your assistant'), daily = make('a', 'link', 'Have it checked every day'); take.type = 'button'; daily.href = '#add';
    take.addEventListener('click', async () => { try { await navigator.clipboard.writeText(text); take.textContent = 'Copied. Now paste it.'; } catch { take.textContent = 'Your browser did not allow it'; } setTimeout(() => { take.textContent = 'Copy this for your assistant'; }, 4000); });
    kids.push(make('p', 'go', take, daily));
  } else kids.push(make('p', 'go', Object.assign(make('a', 'btn', 'Have it checked every day'), { href: '#add' })));
  const foot = make('div', 'foot'), add = (title, l, n) => { if (l.length) foot.append(make('p', '', `${title}: ${few(l, n)}.`)); };
  add('No shutdown date listed for', alive); add('Nothing listed for', r.clean); add('Not followed by Wire, so not known either way', r.outside); add('Not read', [...r.odd.map((l) => (l.length > 60 ? `${l.slice(0, 60)}…` : l)), ...broken.map((x) => x.i.name), ...skipped], 5);
  if (cut) foot.append(make('p', '', 'The folder is very large, so only part of it was opened. The daily check opens more.'));
  foot.append(make('p', '', `${from} compared in this page with Wire’s list, updated ${day(feed.updated)}, ${feed.updated.slice(11, 16)} UTC. Nothing was sent.`)); kids.push(foot);
  show(...kids);
  const hung = pieces({ ...r, bad: many_ });
  if (hung.length) line.hang(hung, { on: () => document.querySelectorAll('#mine .first > li'), words: 'The bad ones fell off.', shaken: true });
  paste(false); $('#toy').scrollIntoView({ block: 'start' });
}

/* ---- the ways in: pasted, opened, dropped ---- */
const paste = (on) => { $('#box').hidden = !on; $('#write').setAttribute('aria-expanded', on); if (on) $('#paste').focus(); };
$('#write').addEventListener('click', () => paste($('#box').hidden));
$('#box').addEventListener('submit', (e) => { e.preventDefault(); check([{ text: $('#paste').value }]); });
$('#sample').addEventListener('click', () => { paste(false); check([{ text: '# a made-up project\nlitellm==1.82.8\nopenai==3.76.0\nlangchain>=1.7.0\nlangflow~=1.8.0\nnumpy==2.3.1\nopenclaw@2026.6.1\ngpt-4o' }], { example: true }); });

const MOST = 3000;
async function openAll(files, more = {}) {
  const inputs = [], skipped = []; let size = 0;
  for (const [name, f] of files) {
    if (/^\.env/i.test(name.split('/').pop()) || f.size > 4e7 || (size += f.size) > 1.5e8) { skipped.push(name); continue; }
    try { inputs.push({ name, text: await f.text() }); } catch { skipped.push(name); }
  }
  return check(inputs, { ...more, skipped });
}
$('#file').addEventListener('change', (e) => { const l = [...e.target.files].map((f) => [f.name, f]); e.target.value = ''; paste(false); if (l.length) openAll(l); });

/** The files of a dropped folder that are worth opening. */
async function walk(entry, out, at = '', depth = 0) {
  if (out.length >= MOST || depth > 8) { out.cut = true; return; }
  if (entry.isFile) { const f = await new Promise((yes, no) => entry.file(yes, no)).catch(() => null), room = at ? wanted(at + entry.name) : 4e7; if (f && f.size <= room) out.push([at + entry.name, f]); return; }
  if (depth && SKIP.has(entry.name)) return;
  const reader = entry.createReader(), here = depth ? `${at}${entry.name}/` : `${entry.name}/`;
  for (;;) { const some = await new Promise((yes, no) => reader.readEntries(yes, no)).catch(() => []); if (!some.length) return; for (const e of some) if (!e.isFile || wanted(here + e.name)) await walk(e, out, here, depth + 1); }
}
let over = 0;
const files = (e) => e.dataTransfer?.types.includes('Files'), lit = (on) => { over = on ? over : 0; document.body.classList.toggle('drop', on); };
addEventListener('dragenter', (e) => { if (files(e)) { over++; lit(true); load().catch(() => {}); } });
addEventListener('dragleave', (e) => { if (files(e) && --over <= 0) lit(false); });
addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
addEventListener('drop', async (e) => {
  if (!files(e)) return;
  e.preventDefault(); lit(false); paste(false);
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), out = [];
  show(make('p', 'note', 'Opening your files, here in your browser.'));
  const plain = [...e.dataTransfer.files].map((f) => [f.name, f]);
  for (const one of entries) await walk(one, out);
  if (!entries.length) out.push(...plain);
  openAll(out, { cut: out.cut });
});
