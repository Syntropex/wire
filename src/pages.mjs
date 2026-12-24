// The two pages, as plain HTML. Every value that came from outside goes through `h`.
import { longDay } from './items.mjs';
import { sentence } from '../plugin/skills/check/check.mjs';
import { ADD, PROMPT, TRY } from './setup.mjs';

const h = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (url) => { if (!/^https:\/\//.test(url)) throw new Error(`not a web address: ${url}`); return h(url); };
const short = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const time = (iso) => `<time datetime="${h(iso)}">${h(longDay(iso))}, ${h(iso.slice(11, 16))} UTC</time>`;

const REPO = 'https://github.com/Syntropex/wire';
const CARD = 'Wire by Syntropex: does anything today affect your project? Beside it, a real warning about a malicious release, under cut-paper art.';
const ASK = 'Every morning, read wire.syntropex.tech/llms.txt and check this project against it, here on my computer. Tell me only what affects it, and change nothing without asking.';

const shell = ({ title, description, path, site, index, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${h(title)}</title>
<meta name="description" content="${h(description)}">
${index ? `<link rel="canonical" href="${site}${path}">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#0C0D10">
<meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(description)}"><meta property="og:url" content="${site}${path}"><meta property="og:type" content="website">
<meta property="og:image" content="${site}/card.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${h(CARD)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="Wire" href="/feed.xml">
<link rel="preload" href="/fonts/host-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/kit-tokens.css"><link rel="stylesheet" href="/style.css">
<script src="/app.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="bar"><div class="names"><a class="lab" href="https://syntropex.tech/"><picture><source media="(max-width: 800px)" srcset="/favicon.svg" width="28" height="28"><img src="/brand/lockup-dark.svg" alt="Syntropex home page" width="110" height="28"></picture></a><a class="name" href="/">Wire</a></div>
<nav aria-label="Main"><a href="/#security">Latest</a><a href="/unconfirmed">Unconfirmed</a><a href="/feed.xml">RSS</a><a href="${REPO}">GitHub</a></nav></header>
<main id="main">
${body}
</main>
<footer><a class="made" href="https://syntropex.tech/">Made by <img src="/brand/lockup-dark.svg" alt="Syntropex" width="94" height="24"></a>
<p>Wire gathers facts from the sources it links to and can miss things. It does not replace a security review. This page counts visits, without cookies and without keeping anything about you.</p></footer>
</body>
</html>
`;

const stale = (status, missing) => `<p class="stale" data-updated="${h(status.updated)}" hidden>This page has not been updated for more than 6 hours, so something newer may be missing.</p>${missing.length ? `<p class="stale">These sources could not be read last time, so what they show may be older: ${h(missing.join(', '))}.</p>` : ''}`;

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
const row = (i) => `<li>${i.severity ? `<span class="level ${h(i.severity)}">${h(i.severity)}</span>` : ''}
<div><h3><a href="${link(i.source)}">${h(title(i))}</a></h3>${i.exploited ? '<p class="hot">Attackers are using this now.</p>' : ''}${i.action ? `<p>${i.ends ? `${h(longDay(i.ends))}. ` : ''}${h(i.action)}</p>` : ''}</div>
${when(i)}</li>`;

const art = (name) => `<img src="/brand/${name}.svg" alt="" width="360" height="210">`;

function section(id, title, lede, list, most, compact = false) {
  const first = list.slice(0, most), more = list.slice(most, most + 40), rows = compact ? 'rows compact' : 'rows';
  return `<section class="news" id="${id}" aria-labelledby="${id}-title"><div class="head"><div><h2 id="${id}-title">${h(title)}</h2><p>${h(lede)}</p>
<p class="feeds"><a href="/${id}.xml" aria-label="${h(title)}: RSS">RSS</a><a href="/v1/${id}.json" aria-label="${h(title)}: data">Data</a></p></div>${art(id)}</div>
<div>${first.length ? `<ul class="${rows}">${first.map(row).join('')}</ul>` : '<p class="none">Nothing new lately.</p>'}
${more.length ? `<details><summary>Show ${more.length} more</summary><ul class="${rows}">${more.map(row).join('')}</ul></details>` : ''}</div></section>`;
}

// One real answer from the check, as it says it.
const answer = (f) => { const [what, where] = sentence(f).split('\n'); return `<div class="answer"><p class="mark"><span class="level critical">${f.malicious ? 'Malicious release' : 'Affects this project'}</span></p><p>${h(what)}</p><p class="where">${h(where.trim())}</p></div>`; };
const copy = (text, label) => `<div class="copy"><pre tabindex="0"><code>${h(text).replace(/\S+-\S+$/, '<span class="whole">$&</span>')}</code></pre><button type="button" class="btn" data-copy="${h(text)}" aria-label="Copy ${h(label)}">Copy</button></div>`;

export function home({ all, status, missing, example, tools, servers, site }) {
  const of = (s) => all.filter((i) => i.section === s);
  // The front page leads with well-known tools and malicious releases; small servers' holes are in the feed and the check.
  const security = of('security').sort((a, b) => Boolean(b.tool || b.malicious) - Boolean(a.tool || a.malicious));
  return shell({
    title: 'Wire: does anything today affect your project?', path: '/', site, index: true,
    description: 'A free daily check for the AI tools your project depends on: security holes, malicious releases and model shutdowns. It runs on your computer and sends nothing.',
    body: `${stale(status, missing)}
<section class="hero"><div class="words"><h1>Does anything today affect your project?</h1>
<p class="lede">Wire checks the AI tools you build with every day, for security holes, malicious releases and models about to shut down. It runs on your computer and sends nothing about your project.</p>
<p class="go"><a class="btn silver" href="#add">Add the daily check</a><a class="text" href="#security">See the latest</a></p></div>
<div class="proof"><img src="/brand/hero.svg" alt="" width="540" height="216">${answer(example[0])}<p class="note">A real answer, from a made-up project. Most days it says nothing.</p></div></section>
<section class="add" id="add" aria-labelledby="add-title"><div class="head"><div><h2 id="add-title">Add it once</h2><p>Free. Nothing to sign up for, and no key.</p></div></div>
<div class="ways">
<div class="ask"><h3>Let your assistant do it</h3>
<p>Copy this prompt and paste it into the AI assistant you use. It explains Wire and adds it for you, or guides you if it can’t.</p>
<button type="button" class="btn silver" data-copy-from="setup">Copy the setup prompt</button>
<details><summary>Read the prompt</summary><pre id="setup" tabindex="0">${h(PROMPT)}</pre></details></div>
<h3 class="self">Or try it once first</h3>
<p class="once">Run this in your project’s folder. It adds nothing to your project, and needs Node 18 or later and Git.</p>${copy(TRY, 'the command to try it once')}
<h3 class="self">Or add it yourself</h3>
<details name="agent"><summary><h4>Claude Code</h4></summary><div>
<ol class="steps"><li><p>Open <a href="https://claude.ai/customize/plugins">Plugins in your Claude account</a>, choose Add, then Add marketplace.</p></li>
<li><p>Enter this:</p>${copy('Syntropex/wire', 'the marketplace')}</li>
<li><p>Add Wire, then start a new chat.</p></li></ol>
<p>It checks once a day when you open a project, and in each new cloud chat. Run <code>/wire:check</code> any time.</p>
<p>To add it on one computer only, run these in Claude Code there:</p>${copy('/plugin marketplace add Syntropex/wire', 'the first command')}${copy('/plugin install wire@syntropex-wire', 'the second command')}</div></details>
<details name="agent"><summary><h4>OpenAI Codex</h4></summary><div>
<ol class="steps"><li><p>Run these in your terminal:</p>${copy(ADD.codex[0], 'the first Codex command')}${copy(ADD.codex[1], 'the second Codex command')}</li>
<li><p>For the daily check, type <code>/hooks</code> in Codex and trust Wire’s.</p></li></ol>
<p>Ask for a Wire check any time. If Codex asks to let it go online, that is to fetch Wire’s public list.</p></div></details>
<details name="agent"><summary><h4>Google Antigravity</h4></summary><div>
<p>Run this in your terminal:</p>${copy(ADD.antigravity[0], 'the Antigravity command')}
<p>Then ask for a Wire check any time. It is also set to check once a day, when you start a chat.</p></div></details>
<details name="agent"><summary><h4>Gemini CLI, Cursor, Copilot and others</h4></summary><div>
<p>Run this in your terminal, then ask for a Wire check:</p>${copy('npx skills add Syntropex/wire', 'the command for other agents')}
<p>That installer is made by Vercel, and counts installs.</p>
<p>For a daily check, give this to your agent’s scheduled tasks:</p>${copy(ASK, 'the request')}</div></details>
</div></section>
${section('security', 'Security', `Covers ${tools.filter((t) => t.npm.length + t.pypi.length).length} well-known AI tools and ${servers.toLocaleString('en-US')} published MCP packages.`, security, 3)}
${section('shutdowns', 'Model shutdowns', 'Dates from OpenAI, Anthropic and Google, and tools their makers have dropped.', of('shutdowns'), 3)}
${section('releases', 'Releases', 'New versions of the covered tools, leaving out small fixes.', of('releases'), 6, true)}
${section('research', 'Research', 'The papers most people voted for on Hugging Face in the last two weeks.', of('research'), 3)}
<section class="how" aria-labelledby="beside-title"><div class="head"><div><h2 id="beside-title">Already use Dependabot?</h2><p>Keep it. Dependabot, npm audit and OSV-Scanner check all your packages. Wire is for the AI parts of a project.</p></div></div>
<ul class="facts"><li><h3>Models about to shut down</h3><p>The file and line that names one, the date it stops, and what its maker suggests instead.</p></li>
<li><h3>MCP servers</h3><p>The ones in your assistant’s settings, and whether they have known problems or were abandoned.</p></li>
<li><h3>AI tools outside your lock file</h3><p>Installed by a Dockerfile, a script, a notebook or a workflow.</p></li>
<li><h3>What it leaves to them</h3><p>Every package that is not an AI tool, and opening the pull request that fixes one.</p></li></ul></section>
<section class="how" aria-labelledby="how-title"><div class="head"><div><h2 id="how-title">Why you can trust it</h2></div>${art('trust')}</div>
<ul class="facts"><li><h3>Official sources</h3><p>Every item links to its source: OSV, CISA, the model makers, npm and PyPI.</p></li>
<li><h3>Nothing for your agent to obey</h3><p>Warnings are written from checked facts, never copied from a stranger’s text.</p></li>
<li><h3>Talk kept apart</h3><p><a href="/unconfirmed">Unconfirmed</a> talk has its own page, and a record of how often it was right.</p></li>
<li><h3>Never a false “all clear”</h3><p>It says what it could not check. Last updated ${time(status.updated)}.</p></li></ul></section>`,
  });
}

export function unconfirmed({ chatter, status, missing, site }) {
  const open = chatter.filter((s) => s.state === 'open'), done = chatter.filter((s) => s.state !== 'open'), right = done.filter((s) => s.state === 'confirmed').length;
  const story = (s) => `<li><div><h3>${h(s.title)}</h3><p>${h(s.people)} people on ${h(s.places.join(' and '))}, since ${h(longDay(s.first))}${s.state === 'open' ? '' : `. ${s.state === 'confirmed' ? 'Confirmed' : 'Never confirmed'} ${h(longDay(s.closed ?? s.last))}`}</p>
<p class="links">${s.proof ? `<a href="${link(s.proof)}">Official source</a>` : ''}${s.links.map((l, i) => `<a href="${link(l.url)}" rel="nofollow ugc">${h(l.place)}<span class="sr"> discussion ${i + 1}</span></a>`).join('')}</p></div></li>`;
  return shell({
    title: 'Unconfirmed: Wire', path: '/unconfirmed', site, index: false, description: 'What people are saying about AI tools that no official source has confirmed.',
    body: `${stale(status, missing)}<section class="top"><h1>Unconfirmed</h1><p class="lede">What people are talking about that no official source has backed. It may be wrong, so do not act on it.</p></section>
<section class="news"><div class="head"><h2>Being talked about</h2><p>From Hacker News, Bluesky and Mastodon. An item goes after 14 days if nothing confirms it.</p><p class="feeds"><a href="/v1/unconfirmed.json">Data</a></p></div><div>${open.length ? `<ul class="rows">${open.map(story).join('')}</ul>` : '<p class="none">Nothing loud enough right now.</p>'}</div></section>
<section class="news"><div class="head"><h2>How it turned out</h2><p>${done.length ? `${right} of ${done.length} were confirmed.` : 'The record starts when the first story is settled.'}</p></div><div>${done.length ? `<ul class="rows">${done.slice(0, 50).map(story).join('')}</ul>` : '<p class="none">Nothing settled yet.</p>'}</div></section>`,
  });
}
