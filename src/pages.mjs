// The two pages, as plain HTML. Every value that came from outside goes through `h`.
import { longDay } from './items.mjs';
import { sentence } from '../plugin/skills/check/check.mjs';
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
${home ? '<svg id="run" aria-hidden="true"><path/></svg>\n' : ''}<header class="bar"><div class="names"><a class="lab" href="https://syntropex.tech/"><picture><source media="(max-width: 900px)" srcset="/favicon.svg" width="30" height="30"><img src="/brand/syntropex.svg" alt="Syntropex home page" width="110" height="28"></picture></a><a class="name" href="/">Wire</a></div>
<nav aria-label="Main"><a href="/#news">News</a><a href="/#add">Add it</a><a class="wide" href="/unconfirmed">Unconfirmed</a><a class="wide" href="/feed.xml">RSS</a><a href="${REPO}">GitHub</a></nav></header>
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

/** What leads the news: the newest malicious release, the newest hole in another package, and the next two shutdowns. */
export function lead(all) {
  const of = (s) => all.filter((i) => i.section === s), name = (i) => i.packages?.[0]?.name;
  const security = [...of('security')].sort((a, b) => Boolean(b.tool) - Boolean(a.tool)), first = security.find((i) => i.malicious) ?? security[0];
  const second = security.find((i) => !i.malicious && name(i) !== name(first));
  return [...new Set([first, second].filter(Boolean)), ...of('shutdowns').filter((i) => i.ends && left(i.ends).n >= 0).slice(0, 2)];
}
const named = (i) => i.models?.[0]?.id ?? i.packages?.[0]?.name ?? title(i);
const tag = (i) => `<li class="tag"><b>${h(named(i))}</b><p>${h(i.title)}. ${h(i.action ?? '')}</p><p class="d"><a href="${link(i.source)}">Source<span class="sr"> for ${h(named(i))}</span></a>${when(i)}</p></li>`;

function section(id, title, lede, list, most) {
  const first = list.slice(0, most), more = list.slice(most, most + 40);
  return `<section id="${id}" aria-labelledby="${id}-title"><h3 id="${id}-title">${h(title)}</h3><p>${h(lede)}</p>
${first.length ? `<ul class="plain">${first.map(row).join('')}</ul>` : '<p class="none">Nothing new lately.</p>'}
${more.length ? `<details><summary>Show ${more.length} more</summary><ul class="plain">${more.map(row).join('')}</ul></details>` : ''}
<p class="feeds"><a href="/${id}.xml" aria-label="${h(title)}: RSS">RSS</a><a href="/v1/${id}.json" aria-label="${h(title)}: data">Data</a></p></section>`;
}

// One real answer from the check, as it says it.
const answer = (f) => { const [what, where] = sentence(f).split('\n'); return `<figure class="answer"><blockquote><p>${h(what)}</p><p class="where">${h(where.trim())}</p></blockquote><figcaption>A real answer, from a made-up project. Most days it says nothing.</figcaption></figure>`; };
const copy = (text, label) => `<div class="cp"><code>${h(text)}</code><button type="button" data-copy="${h(text)}" aria-label="Copy ${h(label)}">Copy</button></div>`;

export function home({ all, status, missing, example, line, tools, servers, site }) {
  const led = lead(all), of = (s) => all.filter((i) => i.section === s && !led.includes(i));
  // The page leads with well-known tools and malicious releases; small servers' holes are in the feed and the check.
  const security = of('security').sort((a, b) => Boolean(b.tool || b.malicious) - Boolean(a.tool || a.malicious));
  return shell({
    title: 'Wire: shake the bad ones out of your project', path: '/', site, index: true, home: true,
    description: 'A free daily check for the AI tools your project depends on: security holes, malicious releases and model shutdowns. It runs on your computer and sends nothing about your project.',
    body: `${stale(status, missing)}
<section class="hero">
<div class="words"><h1>Shake out <br class="wide">the <span class="bad">bad</span>&nbsp;ones</h1>
<div class="say"><p>Wire is a free daily check for the AI tools your project depends on. It finds security holes, malicious releases and models about to shut down, and tells you the fix.</p>
<p class="go"><a class="btn" href="#check">Check my project</a><a class="link" href="#add">Add the daily check</a></p></div></div>
<div class="toy" id="toy" data-line="${h(JSON.stringify(line))}"><svg id="line" aria-hidden="true"></svg><p id="chat" class="chat" aria-hidden="true"></p>
<ul class="hung">${line.map((i) => `<li>${h(i.say)}</li>`).join('')}</ul>
<div class="ctl" hidden><button type="button" id="shake" class="btn ink">Shake the wire</button><button type="button" id="sound" class="snd" aria-pressed="true">Sound on</button><p>Real items from Wire’s feed, ${h(longDay(status.updated))}. Pluck the wire, too.</p></div></div>
</section>

<section class="check" id="check" aria-labelledby="check-t">
<div class="intro"><h2 id="check-t">Hang yours up</h2>
<p>Paste a lock file, a <code>package.json</code>, a <code>requirements.txt</code>, your MCP settings or a few model names. It is compared here, in this page. Nothing you paste is sent anywhere.</p></div>
<form class="box" id="box" novalidate><label for="paste">Your list</label>
<textarea id="paste" rows="9" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="litellm==1.82.8&#10;openai==3.76.0&#10;gpt-4o"></textarea>
<div class="acts"><button class="btn" type="submit">Check my project</button><button class="link" type="button" id="sample">Try a made-up one</button><label class="link file">Open a file<input type="file" id="file"></label></div>
<noscript><p>This box needs JavaScript, because the check runs in your browser. The daily check below does not need this page at all.</p></noscript>
<div id="out" role="status" aria-live="polite"></div></form>
<div class="means">
<div><h3>If it finds something</h3><p>That version, or that model, is on a public list, with a link to it. The fix shown has no hole that Wire knows about.</p></div>
<div><h3>If it finds nothing</h3><p>Nothing Wire knows about matches what you pasted. That is not a promise that it is safe. A tool Wire does not follow, or a package that is not in your list, will not show.</p></div>
<div><h3>How fresh it is</h3><p>It uses the same list as the daily check, gathered again every hour. Last updated ${time(status.updated)}.</p></div></div>
</section>

<section class="news" id="news" aria-labelledby="news-t">
<div class="top"><h2 id="news-t">On the wire</h2><p>Today’s news for ${tools.filter((t) => t.npm.length + t.pypi.length).length} well-known AI tools and ${servers.toLocaleString('en-US')} published MCP packages. Updated every hour from official sources.</p></div>
${led.length ? `<ul class="tags">${led.map(tag).join('')}</ul>` : '<p class="tags none">Nothing new lately.</p>'}
<div class="lists">
${section('security', 'Security', 'Holes and malicious releases.', security, 4)}
${section('shutdowns', 'Model shutdowns', 'Dates from OpenAI, Anthropic and Google, and tools their makers have dropped.', of('shutdowns'), 4)}
${section('releases', 'New versions', 'Of the tools Wire follows, leaving out small fixes.', of('releases'), 6)}
${section('research', 'Papers people voted for', 'On Hugging Face, in the last two weeks.', of('research'), 5)}
</div></section>

<section class="add" id="add" aria-labelledby="add-t">
<div class="top"><h2 id="add-t">Then leave it up</h2><p>Add the check once and it looks every day. Free, with no account and no key. When nothing new affects you, it says nothing.</p></div>
<div class="ways">
<div><div class="ask"><h3>Let your assistant do it</h3>
<p>Copy this prompt into the AI assistant you use. It explains Wire and adds it for you, or guides you if it can’t.</p>
<button type="button" class="btn white" data-copy-from="setup">Copy the setup prompt</button>
<details><summary>Read the prompt</summary><pre id="setup" tabindex="0">${h(PROMPT)}</pre></details></div>
${example.length ? answer(example[0]) : ''}</div>
<div class="own"><h3>Or try it once first</h3>
<p>Run this in your project’s folder. It adds nothing to your project, and needs Node 18 or later.</p>${copy(TRY, 'the command to try it once')}
<h3 class="self">Or add it yourself</h3>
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
</div></section>

<section class="reads" aria-labelledby="reads-t">
<h2 id="reads-t">It reads a lot. It sends nothing about your project.</h2>
<dl>
<div><dt>Reads</dt><dd>Lock files, package.json, pyproject.toml, requirements files, MCP settings, the npm programs on your computer, and the model names in your code.</dd></div>
<div><dt>Never opens</dt><dd>.env files.</dd></div>
<div><dt>Goes online for</dt><dd>Wire’s public files. They are the same for everyone, and compared where your project is.</dd></div>
<div><dt>Gets its facts from</dt><dd>OSV, CISA, npm, PyPI, the MCP registry and the model makers’ own pages. Every item links to its source.</dd></div>
<div><dt>Nothing for your agent to obey</dt><dd>Warnings are written from checked facts, never copied from a stranger’s text. <a href="/unconfirmed">Unconfirmed talk</a> has its own page.</dd></div>
<div><dt>When it can’t tell</dt><dd>It says so. It never says “all clear” when it does not know.</dd></div>
</dl>
<div class="beside"><h3>Already use Dependabot?</h3><div><p>Keep it. Dependabot, npm audit and OSV-Scanner check all your packages. Wire is for the AI parts of a project, and adds what those are not made for:</p>
<ul><li>Models about to shut down: the file and line that names one, and what its maker suggests instead.</li><li>The MCP servers in your assistant’s settings.</li><li>AI tools outside your lock file, installed by a Dockerfile, a script, a notebook or a workflow.</li></ul></div></div>
</section>

<section class="end"><h2>Go on, give it a shake</h2>
<p class="go"><a class="btn" href="#check">Check my project</a><a class="link" href="#add">Add the daily check</a></p>
<div id="tail" aria-hidden="true"></div></section>`,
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
