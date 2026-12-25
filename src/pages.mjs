// The two pages, as plain HTML. Every value that came from outside goes through `h`.
import { longDay } from './items.mjs';
import { ADD, PROMPT, TRY } from './setup.mjs';

const h = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (url) => { if (!/^https:\/\//.test(url)) throw new Error(`not a web address: ${url}`); return h(url); };
const short = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const time = (iso) => `<time datetime="${h(iso)}">${h(longDay(iso))}, ${h(iso.slice(11, 16))} UTC</time>`;

const REPO = 'https://github.com/Syntropex/wire';
const CARD = 'Wire by Syntropex: find the bad ones. Software hangs on a blue wire as light bulbs: the good ones are lit, and the bad ones are cracked, smashed or going dim.';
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
<nav aria-label="Main"><a href="/#check">Check</a><a href="/#urgent">Urgent</a><a href="/#add">Set up</a><a class="wide" href="/#news">News</a><a class="wide" href="/#trust">Trust</a><a class="wide" href="/unconfirmed">Unconfirmed</a><a class="wide" href="/feed.xml">RSS</a><a class="wide" href="${REPO}">GitHub</a></nav></header>
<main id="main">
${body}
</main>
<footer>
<p><a href="/feed.xml">RSS</a><a href="/llms.txt">For agents</a><a href="/unconfirmed">Unconfirmed talk</a><a href="${REPO}">Code, MIT license</a></p>
<p class="made"><a href="https://syntropex.tech/">Made by <img src="/brand/syntropex.svg" alt="Syntropex" width="110" height="28"></a></p>
${home ? '' : `<p class="small">Wire gathers facts from the sources it links to and can miss things. It does not replace a security review. This page counts visits, without cookies and without keeping anything about you.</p>`}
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


export function home({ all, status, missing, urgent, security = all.filter((i) => i.section === 'security'), line, tools, servers, site }) {
  const of = (s) => all.filter((i) => i.section === s);
  return shell({
    title: 'Wire: find the bad ones in your project', path: '/', site, index: true, home: true,
    description: 'A free daily check for the AI tools your project depends on: security holes, malicious releases and model shutdowns. It runs on your computer and sends nothing about your project.',
    body: `${stale(status, missing)}
<section class="hero"><h1>Find the <span class="bad">bad</span> ones</h1>
<div class="say"><p>Wire is a free daily check for the AI tools your project depends on. It finds security holes, malicious releases and models about to shut down, and tells you the fix.</p>
<div class="start"><p class="go"><button type="button" class="btn" data-copy-from="setup">Copy the setup prompt</button></p>
<p class="hint">Paste the prompt into your AI assistant to set it up.</p></div></div>
<div class="toy" id="toy" data-line="${h(JSON.stringify(line))}"><svg id="line" aria-hidden="true"></svg><p id="chat" class="chat" aria-hidden="true"></p></div>
<div class="ctl" id="check" hidden><p class="shake"><button type="button" id="shake" class="btn ink">Swap the bad ones</button><button type="button" id="sound" class="snd" aria-pressed="true">Sound on</button></p>
<p class="yours"><b id="yours-t">Now check yours</b><label class="btn line file">Open files<input type="file" id="file" multiple aria-describedby="yours-d"></label><button class="btn line" type="button" id="write" aria-expanded="false" aria-controls="box">Paste a list</button><button class="link" type="button" id="sample">Try an example</button></p>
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

<section id="trust" aria-labelledby="trust-t"><h2 id="trust-t">Security and trust</h2><p class="lede">You should be able to check a tool that checks your project.</p>
<div class="facts">
<div><h3>Your project stays with you</h3><p>The check runs where your project is. It downloads public lists, the same for everyone, and compares them there. It sends nothing about your project, and there is no account and no key. The check on this page works the same way, in your browser.</p></div>
<div><h3>It only reads</h3><p>It changes nothing in your project. It reads package and lock files, MCP settings, the npm programs on your computer, and your code for install commands and model names. It never opens .env files. It keeps one small note per project in your home folder, so it does not tell you the same thing twice.</p></div>
<div><h3>Every warning has a source</h3><p>The facts come from OSV, CISA, npm, PyPI, the MCP registry and the model makers’ own pages, and each one links to where it came from. Warnings are written from checked facts, never copied from a stranger’s text, so there is nothing in them for your agent to obey.</p></div>
<div><h3>You can look inside</h3><p>All of the code is public. The check brings in no other packages. The npm package carries a signed record of the public code it was built from.</p><p class="links"><a href="${REPO}/tree/main/plugin/skills/check">Read the check’s code</a><a href="https://www.npmjs.com/package/@syntropex/wire#provenance">See the npm record</a></p></div>
<div><h3>It says what it does not know</h3><p>Wire can miss things, so finding nothing is not a promise that you are safe. It tells you what it could not check, and when its list is more than 6 hours old.</p></div>
<div><h3>No tracking</h3><p>This page counts visits: which page was opened and which site linked to it. It uses no cookies and keeps nothing about you. The daily check and the feeds are not counted.</p></div>
</div>
<div class="report"><p><b>Already use Dependabot?</b> Keep it. It checks all your packages. Wire is for the AI parts: models about to shut down, MCP servers, and AI tools installed by a Dockerfile, a script, a notebook or a workflow.</p>
<p><b>Found a security problem in Wire?</b> Email <a href="mailto:contact@syntropex.tech">contact@syntropex.tech</a>. Please do not open a public issue for it.</p></div></section>`,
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
