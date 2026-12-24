// The home page: the wire you can shake, the blue line down the page, and the check of a pasted list.
import { toy } from './toy.js';
import { follow, open, read, run } from './check.js';

const $ = (s) => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

/* ---- the toy and the wire down the page ---- */
const told = make('p', 'sr'); told.setAttribute('role', 'status'); $('#toy').append(told); $('.ctl').hidden = false;
const line = toy({ line: JSON.parse($('#toy').dataset.line), box: $('#toy'), svg: $('#line'), chat: $('#chat'), shakeButton: $('#shake'), soundButton: $('#sound'), still, told: (t) => { told.textContent = t; }, floorPad: () => $('.ctl').offsetHeight + 16 });

// "wire" in one stroke, the way the page ends.
const WORD = [[-40, 100], [-26, 97], [-10, 72], [4, 34], [14, 78], [32, 101], [52, 84], [62, 40], [70, 80], [88, 101], [108, 84], [118, 36], [134, 48], [152, 62], [166, 36], [170, 80], [184, 101], [204, 84], [220, 42], [226, 24], [236, 40], [254, 41], [257, 78], [272, 101], [292, 88], [318, 62], [326, 38], [310, 25], [294, 44], [297, 84], [320, 102], [350, 86], [372, 58]];
const curve = (p) => { let d = ''; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c, t = 0.17; d += `C${[b[0] + (c[0] - a[0]) * t, b[1] + (c[1] - a[1]) * t, c[0] - (e[0] - b[0]) * t, c[1] - (e[1] - b[1]) * t, c[0], c[1]].map((n) => n.toFixed(1)).join(' ')}`; } return d; };

let start;
function lay() {
  const W = document.documentElement.clientWidth, top = document.body.getBoundingClientRect().top, fat = W < 900 ? 9 : 14, r = W < 900 ? 24 : 60, L = start.edge, R = W - start.edge;
  const at = (s) => { const b = $(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top - top, b: b.bottom - top, h: b.height }; };
  const toyAt = at('#toy'), box = at('#box'), tags = at('.tags'), add = at('#add'), reads = at('.reads'), tail = at('#tail'), h = fat / 2;
  const y0 = toyAt.t + start.y, addY = add.t + (W < 900 ? 52 : 90), readsY = reads.t + (W < 900 ? 52 : 90);
  const pts = [[start.x, y0], [R, y0], [R, box.t - h], [box.l - h, box.t - h, 'box'], [box.l - h, box.b + h, 'box'], [R, box.b + h], [R, tags.t - 8], [L, tags.t - 8], [L, addY], [R, addY], [R, readsY], [L, readsY], [L, tail.t + tail.h * 0.8]];
  const loops = { 8: 0.62, 10: 0.36 }, k = (W - 2 * L) / 412, word = WORD.map(([x, y]) => [L + r + (x + 40) * ((W - 2 * L - r) / 412), tail.t + tail.h * 0.8 + (y - 100) * k * 1.02]);
  let d = `M${pts[0].join(' ')}`;
  const last = pts.length - 1, seq = [...pts, word[0]];
  for (let i = 1; i <= last; i++) {
    const [px, py] = seq[i - 1], [x, y, kind] = seq[i], [nx, ny] = seq[i + 1], rr = kind ? (W < 600 ? 18 : 26) + h : r, u = [Math.sign(x - px), Math.sign(y - py)], n = i === last ? [1, 0] : [Math.sign(nx - x), Math.sign(ny - y)];
    if (loops[i - 1]) { const c = px + (x - px) * loops[i - 1], s = W < 900 ? 24 : 46, dir = u[0]; d += `L${c - dir * 1.5 * s} ${y}C${c + dir * 1.1 * s} ${y} ${c + dir * 1.7 * s} ${y - 2.2 * s} ${c} ${y - 2.2 * s}C${c - dir * 1.7 * s} ${y - 2.2 * s} ${c - dir * 1.1 * s} ${y} ${c + dir * 1.5 * s} ${y}`; }
    d += `L${x - u[0] * rr} ${y - u[1] * rr}Q${x} ${y} ${x + n[0] * rr} ${y + n[1] * rr}`;
  }
  d += curve(word);
  $('#run path').setAttribute('d', d); 
  let dot = $('#run circle'); if (!dot) { dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); $('#run').append(dot); }
  const i = word[14]; dot.setAttribute('cx', i[0]); dot.setAttribute('cy', i[1] - 30 * k); dot.setAttribute('r', fat * 0.85); dot.setAttribute('fill', '#1238e6');
}
let w = 0, hgt = 0;
const fit = () => { const b = $('#toy'); if (b.clientWidth !== w || Math.abs(b.clientHeight - hgt) > 1) { w = b.clientWidth; hgt = b.clientHeight; start = line.size(); } lay(); };
fit(); new ResizeObserver(fit).observe(document.body); document.fonts?.load('800 16px Anybody').catch(() => {}).then(() => { w = 0; fit(); setTimeout(line.hello, 350); });

/* ---- the check ---- */
let feed = null, loading = null, servers = null;
const get = (name) => fetch(`/v1/${name}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
// Only asked for when something pasted is not among the tools, to say whether it is a published MCP package.
const known = () => (servers ??= get('servers').then((j) => follow(feed, j.packages)).catch(() => { servers = null; }));
const load = () => (loading ??= get('check').then((j) => (feed = open(j))).catch((e) => { loading = null; throw e; }));
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); load().catch(() => {}); } }, { rootMargin: '600px' }).observe($('#box'));

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const source = (url, text = 'Source') => { const a = make('a', '', text); a.href = url; return a; };
const few = (l, n = 12) => (l.length > n ? `${l.slice(0, n).join(', ')} and ${l.length - n} more` : l.join(', '));

function found(b) {
  if (b.type === 'model') {
    const when = b.left < 0 ? `was shut down on ${day(b.date)}` : b.left === 0 ? 'shuts down today' : `shuts down in ${many(b.left, 'day')}, on ${day(b.date)}`;
    return make('li', 'bad', make('b', '', b.id), `This model ${when}, on ${b.provider}'s API. `, make('span', 'fix', b.replacements.length ? `${b.provider} suggests ${b.replacements.join(' or ')}. ` : 'Its page lists what to use. '), source(b.url));
  }
  if (b.type === 'dropped') return make('li', 'bad', make('b', '', b.name), 'Its makers marked it as no longer maintained. It will get no security fixes. ', make('span', 'fix', 'Look for a replacement. '), source(b.url));
  const worst = b.list[0], not = b.avoid.length ? ` Do not install ${b.avoid.slice(0, 5).join(', ')}, ${b.avoid.length === 1 ? 'a malicious release' : 'malicious releases'}.` : '';
  const what = worst.malicious ? `This release has malicious code in it${b.list.some((a) => !a.malicious) ? `, and ${many(b.list.filter((a) => !a.malicious).length, 'other known problem')}` : ''}.` : b.list.length === 1 ? `One known problem: ${worst.kind} (${worst.severity}).` : `${b.list.length} known problems, the worst ${worst.kind} (${worst.severity}).`;
  const fix = worst.malicious ? `Remove it, and change any passwords and keys that computer could reach.${b.fixed ? ` If you still need it, use ${b.fixed} or later.${not}` : ''}` : b.fixed ? `Update to ${b.fixed} or later.${not}` : 'No version without a known hole is listed yet.';
  return make('li', 'bad', make('b', '', `${b.name} ${b.version}`), `${what}${!worst.malicious && b.list.some((a) => a.exploited) ? ' Attackers are using at least one of them.' : ''} `, make('span', 'fix', `${fix} `), source(worst.url));
}

async function check(text, name) {
  const out = $('#out'), end = (...kids) => out.replaceChildren(...kids);
  if (!text.trim()) return end(make('p', 'sum', 'Nothing to check yet.'), make('p', '', 'Paste a list in the box, or try the made-up one.'));
  if (!feed) { end(make('p', '', 'Fetching Wire’s list.')); try { await load(); } catch { return end(make('p', 'sum', 'Not checked.'), make('p', '', 'Wire’s list did not load, so nothing was compared. Try again.')); } }
  const got = read(text, feed);
  if (got.broken) return end(make('p', 'sum', 'Not checked.'), make('p', '', 'That starts like JSON but does not read as JSON, so nothing was compared. Paste the whole file.'));
  if (!got.packages.length && !got.models.length) return end(make('p', 'sum', 'Nothing read.'), make('p', '', 'No package or ending model was found in that. One per line works, like litellm==1.82.8 or gpt-4o.'));
  let r = run(got, feed);
  if (r.outside.length) { await known(); r = run(got, feed); }
  const nBad = r.bad.length, kids = [];
  const foot = make('div', 'foot'), isModel = (n) => /^(gpt|claude|gemini|o\d|text-embedding|whisper|tts)(-|$)/i.test(n), alive = r.outside.filter(isModel); r.outside = r.outside.filter((n) => !isModel(n));
  const compared = r.clean.length + r.maybe.length + r.bad.length + alive.length;
  kids.push(make('p', 'sum', nBad ? `${many(nBad, 'thing')} to take down.` : r.maybe.length ? 'Nothing certain. Some to look at.' : compared ? 'Nothing Wire knows about matches.' : 'Nothing here to compare.'));
  if (!nBad && !r.maybe.length) kids.push(make('p', '', compared ? 'That is not the same as safe. It means that no hole, malicious release or shutdown on Wire’s list names what you pasted.' : 'Wire follows AI tools and published MCP packages. It follows none of what you pasted, so it knows nothing about these either way.'));
  if (Date.now() - Date.parse(feed.updated) > feed.staleAfterHours * 36e5) kids.push(make('p', 'late', `Wire’s list has not been updated for more than ${feed.staleAfterHours} hours, so something newer may be missing.`));
  if (feed.missing.length) kids.push(make('p', 'late', `These sources could not be read last time, so what they say may be older: ${feed.missing.join(', ')}.`));
  const list = make('ul', '', ...r.bad.slice(0, 60).map(found), ...r.maybe.slice(0, 40).map((m) => make('li', 'maybe', make('b', '', `${m.name}${m.spec ? ` ${m.spec}` : ''}`), m.spec ? `Can't tell which version you have. ${many(m.n, 'known problem touches', 'known problems touch')} versions this allows${m.malicious ? ', a malicious release among them' : ''}. ` : `No version is written down. ${many(m.n, 'known problem is', 'known problems are')} listed for some versions${m.malicious ? ', a malicious release among them' : ''}. `, make('span', 'fix', m.eco === 'npm' ? 'Paste your package-lock.json to be sure.' : 'Paste the exact version, as pip freeze prints it.'))));
  if (list.children.length) kids.push(list);
  if (alive.length) foot.append(make('p', '', `No shutdown date listed for: ${few(alive)}.`));
  if (r.clean.length) foot.append(make('p', '', `Nothing listed for: ${few(r.clean)}.`));
  if (r.outside.length) foot.append(make('p', '', `Not followed by Wire, so not known either way: ${few(r.outside)}.`));
  if (r.odd.length) foot.append(make('p', '', `Not read: ${few(r.odd, 5)}.`));
  foot.append(make('p', '', `${name ? `${name} was compared` : 'Compared'} in this page with Wire’s list, updated ${day(feed.updated)}, ${feed.updated.slice(11, 16)} UTC. Nothing you pasted was sent.`)); kids.push(foot);
  const next = make('a', 'btn', 'Have it checked every day'); next.href = '#add'; kids.push(make('p', 'next', next));
  end(...kids);
}
$('#box').addEventListener('submit', (e) => { e.preventDefault(); check($('#paste').value); });
$('#sample').addEventListener('click', () => { $('#paste').value = '# a made-up project\nlitellm==1.82.8\nopenai==3.76.0\nlangchain>=1.7.0\nlangflow~=1.8.0\nnumpy==2.3.1\ngpt-4o'; check($('#paste').value, 'This made-up project'); });
$('#file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; if (f.size > 2e7) return check('{', f.name); const t = await f.text(); $('#paste').value = t.length > 200000 ? '' : t; check(t, f.name); });
