// The two pages, as plain HTML. Every value that came from outside goes through `h`.
import { longDay } from './items.mjs';
import { ADD, PROMPT, TRY } from './setup.mjs';

const h = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (url) => { if (!/^https:\/\//.test(url)) throw new Error(`not a web address: ${url}`); return h(url); };
const short = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const time = (iso) => `<time datetime="${h(iso)}">${h(longDay(iso))}, ${h(iso.slice(11, 16))} UTC</time>`;

const REPO = 'https://github.com/Syntropex/wire';
const CARD = 'Wire by Syntropex: shake out the bad ones. Software hangs on a blue wire like washing, and the red pieces have fallen off.';
const ASK = 'Every morning, read wire.syntropex.tech/llms.txt and check this project against it, here on my computer. Tell me only what affects it, and change nothing without asking.';

const shell = ({ title, description, path, site, index, body, home = false }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${h(title)}</title>
<meta name="description" content="${h(description)}">
${index ? `<link rel="canonical" href="${site}${path}">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#ffffff">
<meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(description)}"><meta property="og:url" content="${site}${path}"><meta property="og:type" content="website">
<meta property="og:image" content="${site}/card.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${h(CARD)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="Wire" href="/feed.xml">
<link rel="preload" href="/fonts/anybody.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<script src="/app.js" defer></script>${home ? '<script type="module" src="/home.js"></script>' : ''}
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="bar"><div class="names"><a class="lab" href="https://syntropex.tech/"><picture><source media="(max-width: 900px)" srcset="/favicon.svg" width="30" height="30"><img src="/brand/syntropex.svg" alt="Syntropex home page" width="110" height="28"></picture></a><a class="name" href="/">Wire</a></div>
<nav aria-label="Main"><a href="/#check">Check</a><a href="/#urgent">Urgent</a><a href="/#add">Set up</a><a class="wide" href="/#news">News</a><a class="wide" href="/unconfirmed">Unconfirmed</a><a class="wide" href="/feed.xml">RSS</a><a class="wide" href="${REPO}">GitHub</a></nav></header>
<main id="main">
${body}
</main>
<footer>
<p><a href="/feed.xml">RSS</a><a href="/llms.txt">For agents</a><a href="/unconfirmed">Unconfirmed talk</a><a href="${REPO}">Code, MIT license</a></p>
<p class="made"><a href="https://syntropex.tech/">Made by <img src="/brand/syntropex.svg" alt="Syntropex" width="110" height="28"></a></p>
<p class="small">Wire gathers facts from the sources it links to and can miss things. It does not replace a security review. This page counts visits, without cookies and without keeping anything about you.</p>
</footer>
</body>
</html>
`;

const stale = (status, missing) => `<p class="stale" data-updated="${h(status.updated)}" role="note" hidden>This page has not been updated for more than 6 hours, so something newer may be missing.</p>${missing.length ? `<p class="stale">These sources could not be read last time, so what they show may be older: ${h(missing.join(', '))}.</p>` : ''}`;

const DAY = 864e5;
/** The whole days until a model goes, as the page says it. */
export function left(ends, now = Date.now()) {
  const n = Math.round((Date.parse(ends) - Date.parse(new Date(now).toISOString().slice(0, 10))) / DAY);
  return { n, text: n < 0 ? 'Gone' : n === 0 ? 'Today' : `${n} ${n === 1 ? 'day' : 'days'} left` };
}

const when = (i) => {
  if (i.votes) return `<span class="when">${h(i.votes)} votes</span>`;
  if (i.section !== 'shutdowns') return `<span class="when">${h(short(i.date))}</span>`;
  if (!i.ends) return '<span class="when">Archived</span>';
  const { n, text } = left(i.ends);
  return `<span class="when${n >= 0 && n <= 30 ? ' soon' : ''}">${text}</span>`;
};
// The date of a shutdown is on its own line, so the title need not say it too.
const title = (i) => (i.ends ? i.title.replace(` on ${longDay(i.ends)}`, '') : i.title);
const row = (i) => `<li><div><a href="${link(i.source)}">${h(title(i))}</a>${i.exploited ? '<p class="hot">Attackers are using this now.</p>' : ''}${i.action ? `<p>${i.severity ? `<b class="level ${h(i.severity)}">${h(i.severity[0].toUpperCase() + i.severity.slice(1))}.</b> ` : ''}${i.ends ? `${h(longDay(i.ends))}. ` : ''}${h(i.action)}</p>` : ''}</div>
${when(i)}</li>`;

/** Several holes in one package are one thing to do, with each of them inside. */
const group = (i) => `<li class="many"><details><summary><span><b>${h(i.title)}</b><span><b class="level ${h(i.severity)}">${h(i.severity[0].toUpperCase() + i.severity.slice(1))}.</b> ${h(i.action)}</span></span>${when(i)}</summary><ul class="plain">${i.same.map(row).join('')}</ul></details></li>`;
const rows = (list) => list.map((i) => (i.same ? group(i) : row(i))).join('');

const first = (i) => `<li><b>${h(i.name)}</b><p>${h(i.what)}</p><p class="act">${h(i.act)}</p><p class="d">${when({ ...i, section: i.ends ? 'shutdowns' : 'security' })}<a href="${link(i.source)}">Source<span class="sr"> for ${h(i.name)}</span></a></p></li>`;

function section(id, title, lede, list, most) {
  const first = list.slice(0, most), more = list.slice(most, most + 40);
  return `<section id="${id}" aria-labelledby="${id}-title"><h3 id="${id}-title">${h(title)}</h3><p>${h(lede)}</p>
${first.length ? `<ul class="plain">${rows(first)}</ul>` : '<p class="none">Nothing new lately.</p>'}
${more.length ? `<details><summary>Show ${more.length} more</summary><ul class="plain">${rows(more)}</ul></details>` : ''}
<p class="feeds"><a href="/${id}.xml" aria-label="${h(title)}: RSS">RSS</a><a href="/v1/${id}.json" aria-label="${h(title)}: data">Data</a></p></section>`;
}

const copy = (text, label) => `<div class="cp"><code>${h(text)}</code><button type="button" data-copy="${h(text)}" aria-label="Copy ${h(label)}">Copy</button></div>`;

const ask = (q, a) => `<details name="ask"><summary>${q}</summary>${a}</details>`;

export function home({ all, status, missing, urgent, security = all.filter((i) => i.section === 'security'), line, tools, servers, site }) {
  const of = (s) => all.filter((i) => i.section === s);
  return shell({
    title: 'Wire: shake the bad ones out of your project', path: '/', site, index: true, home: true,
    description: 'A free daily check for the AI tools your project depends on: security holes, malicious releases and model shutdowns. It runs on your computer and sends nothing about your project.',
    body: `${stale(status, missing)}
<section class="hero"><h1>Shake out the <span class="bad">bad</span> ones</h1>
<div class="say"><p>Wire is a free daily check for the AI tools your project depends on. It finds security holes, malicious releases and models about to shut down, and tells you the fix.</p>
<div class="start"><p class="go"><button type="button" class="btn" data-copy-from="setup">Copy the setup prompt</button></p>
<p class="hint">Paste the prompt into your AI assistant to set it up.</p></div></div>
<div class="toy" id="toy" data-line="${h(JSON.stringify(line))}"><svg id="line" aria-hidden="true"></svg><p id="chat" class="chat" aria-hidden="true"></p></div>
<div class="ctl" id="check" hidden><p class="shake"><button type="button" id="shake" class="btn ink">Shake the wire</button><button type="button" id="sound" class="snd" aria-pressed="true">Sound on</button></p>
<p class="yours"><b id="yours-t">Now hang yours up</b><label class="btn line file">Open files<input type="file" id="file" multiple aria-describedby="yours-d"></label><button class="btn line" type="button" id="write" aria-expanded="false" aria-controls="box">Paste a list</button><button class="link" type="button" id="sample">Try an example</button></p>
<p class="safe" id="yours-d">Lock files, <code>package.json</code>, <code>requirements.txt</code>, MCP settings or code<span class="mouse">, or drop your whole folder here</span>. It is compared in this page and never sent.</p>
<form class="box" id="box" novalidate hidden><label for="paste">Package names with versions, or a whole file. One per line works.</label>
<textarea id="paste" rows="6" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="litellm==1.82.8&#10;openai==3.76.0&#10;gpt-4o"></textarea>
<p><button class="btn" type="submit">Check it</button></p></form></div>
<noscript><p class="nojs">Checking your own files here needs JavaScript, because it runs in your browser. The daily check does not.</p></noscript>
</section>

<section class="mine" id="mine" aria-labelledby="mine-t" hidden></section>

<section class="urgent" id="urgent" aria-labelledby="urgent-t">
<div class="top"><h2 id="urgent-t">Urgent now</h2><p>Updated ${time(status.updated)}. <a href="#news">See all the news</a></p></div>
${urgent.length ? `<ul class="first">${urgent.map(first).join('')}</ul>` : '<p class="none">Nothing urgent right now.</p>'}
</section>

<section class="add" id="add" aria-labelledby="add-t">
<div><h2 id="add-t">Have it checked every day</h2>
<p>Wire looks at your project once a day, on your computer, and speaks up only when something new affects you. Free, with no account and no key.</p>
<button type="button" class="btn white" data-copy-from="setup">Copy the setup prompt</button>
<p>Paste it into your AI assistant. It explains Wire, adds it, and changes nothing in your project without asking.</p>
<details><summary>Read the prompt</summary><pre id="setup" tabindex="0">${h(PROMPT)}</pre></details></div>
<div><p class="or">Run it once in your project’s folder, with Node 18 or later:</p>${copy(TRY, 'the command to try it once')}
<p class="or">Or add it yourself:</p>
<details name="agent"><summary>Claude Code</summary>
<p>Open <a href="https://claude.ai/customize/plugins">Plugins in your Claude account</a>, choose Add, then Add marketplace. Enter this, add Wire, and start a new chat.</p>${copy('Syntropex/wire', 'the marketplace')}
<p>It checks once a day when you open a project, and in each new cloud chat. Run <code>/wire:check</code> any time.</p>
<p>To add it on one computer only, run these in Claude Code there:</p>${copy('/plugin marketplace add Syntropex/wire', 'the first command')}${copy('/plugin install wire@syntropex-wire', 'the second command')}</details>
<details name="agent"><summary>OpenAI Codex</summary>
<p>Run these in your terminal:</p>${copy(ADD.codex[0], 'the first Codex command')}${copy(ADD.codex[1], 'the second Codex command')}
<p>For the daily check, type <code>/hooks</code> in Codex and trust Wire’s. If Codex asks to let it go online, that is to fetch Wire’s public list.</p></details>
<details name="agent"><summary>Google Antigravity</summary>
<p>Run this in your terminal:</p>${copy(ADD.antigravity[0], 'the Antigravity command')}
<p>Then ask for a Wire check any time. It is also set to check once a day, when you start a chat.</p></details>
<details name="agent"><summary>Gemini CLI, Cursor, Copilot and others</summary>
<p>Run this in your terminal, then ask for a Wire check:</p>${copy('npx skills add Syntropex/wire', 'the command for other agents')}
<p>That installer is made by Vercel, and counts installs.</p>
<p>For a daily check, give this to your agent’s scheduled tasks:</p>${copy(ASK, 'the request')}</details></div>
</section>

<section class="news" id="news" aria-labelledby="news-t">
<div class="top"><h2 id="news-t">All the news</h2><p>For ${tools.filter((t) => t.npm.length + t.pypi.length).length} well-known AI tools and ${servers.toLocaleString('en-US')} published MCP packages, every hour.</p></div>
<div class="lists">
${section('security', 'Security', 'Holes and malicious releases.', security, 3)}
${section('shutdowns', 'Model shutdowns', 'And tools their makers have dropped.', of('shutdowns'), 3)}
${section('releases', 'New versions', 'Leaving out small fixes.', of('releases'), 5)}
${section('research', 'Research', 'The papers most people voted for on Hugging Face in the last two weeks.', of('research'), 3)}
</div></section>

<section class="asks" aria-labelledby="asks-t"><h2 id="asks-t">Good to know</h2><div>
${ask('What does it read?', '<p>Lock files, package.json, pyproject.toml, requirements files, MCP settings, the npm programs on your computer, and the model names in your code. It never opens .env files.</p>')}
${ask('What does it send?', '<p>Nothing about your project. It downloads Wire’s public files, the same for everyone, and compares them where your project is.</p>')}
${ask('Where do the facts come from?', '<p>OSV, CISA, npm, PyPI, the MCP registry and the model makers’ own pages. Every item links to its source. Warnings are written from checked facts, never copied from a stranger’s text, so there is nothing in them for your agent to obey. <a href="/unconfirmed">Unconfirmed talk</a> has its own page.</p>')}
${ask('What if it finds nothing?', '<p>Then nothing Wire knows about matches what you use. That is not a promise that it is safe. It says what it could not check, and never says “all clear” when it does not know.</p>')}
${ask('Already use Dependabot?', '<p>Keep it. Dependabot, npm audit and OSV-Scanner check all your packages. Wire is for the AI parts of a project: the file and line that names a model about to shut down, the MCP servers in your assistant’s settings, and AI tools installed by a Dockerfile, a script, a notebook or a workflow.</p>')}
</div></section>`,
  });
}

export function unconfirmed({ chatter, status, missing, site }) {
  const open = chatter.filter((s) => s.state === 'open'), done = chatter.filter((s) => s.state !== 'open'), right = done.filter((s) => s.state === 'confirmed').length;
  const story = (s) => `<li><div><b>${h(s.title)}</b><p>${h(s.people)} people on ${h(s.places.join(' and '))}, since ${h(longDay(s.first))}${s.state === 'open' ? '' : `. ${s.state === 'confirmed' ? 'Confirmed' : 'Never confirmed'} ${h(longDay(s.closed ?? s.last))}`}</p>
<p class="links">${s.proof ? `<a href="${link(s.proof)}">Official source</a>` : ''}${s.links.map((l, i) => `<a href="${link(l.url)}" rel="nofollow ugc">${h(l.place)}<span class="sr"> discussion ${i + 1}</span></a>`).join('')}</p></div></li>`;
  return shell({
    title: 'Unconfirmed: Wire', path: '/unconfirmed', site, index: false, description: 'What people are saying about AI tools that no official source has confirmed.',
    body: `${stale(status, missing)}<section class="talk"><h1>Unconfirmed</h1><p class="lede">What people are talking about that no official source has backed. It may be wrong, so do not act on it.</p>
<div class="lists"><section><h2>Being talked about</h2><p>From Hacker News, Bluesky and Mastodon. An item goes after 14 days if nothing confirms it.</p>${open.length ? `<ul class="plain">${open.map(story).join('')}</ul>` : '<p class="none">Nothing loud enough right now.</p>'}<p class="feeds"><a href="/v1/unconfirmed.json">Data</a></p></section>
<section><h2>How it turned out</h2><p>${done.length ? `${right} of ${done.length} were confirmed.` : 'The record starts when the first story is settled.'}</p>${done.length ? `<ul class="plain">${done.slice(0, 50).map(story).join('')}</ul>` : '<p class="none">Nothing settled yet.</p>'}</section></div></section>`,
  });
}
