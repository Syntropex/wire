// The pictures on the GitHub page (docs/pictures/) and the card a shared link shows (site/card.png).
//
//   npm run gather && npm run build && node art/pictures.mjs
//
// Needs Playwright, which is not a dependency of Wire. The news page is a photograph of the built site, and
// the answers are what the check really says about the small made-up project below.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('..', import.meta.url)), dist = path.join(root, 'dist'), out = path.join(root, 'docs/pictures');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const name = path.join(dist, path.normalize(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(name, (e, body) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(name)] ?? 'text/plain' }); r.end(body); });
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const at = `http://127.0.0.1:${server.address().port}`;

const project = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-'));
for (const [name, text] of Object.entries({
  'requirements.txt': 'litellm==1.82.8\nopenai==2.8.0\n',
  '.mcp.json': '{ "mcpServers": { "files": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem@2025.3.28"] } } }\n',
  'src/chat.py': 'client = OpenAI()\nmodel = "gpt-4o"\n',
})) { fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true }); fs.writeFileSync(path.join(project, name), text); }
// No home folder and no PATH, so nothing on the computer that takes the picture gets into it.
const said = execFileSync(process.execPath, [path.join(root, 'plugin/skills/check/check.mjs'), project], { encoding: 'utf8', env: { HOME: project, WIRE_HOME: path.join(project, '.wire'), PATH: '', ...(process.env.HTTPS_PROXY && { HTTPS_PROXY: process.env.HTTPS_PROXY, NODE_USE_ENV_PROXY: '1', NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS ?? '' }) } });
fs.rmSync(project, { recursive: true });
const h = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const found = said.split(/\n(?=\d+\. )/).slice(1).map((f) => f.split('\n').map((l) => l.trim()).filter(Boolean));
if (found.length !== 3) throw new Error(`expected three answers:\n${said}`);

const css = `
  html, body { background: transparent; } body { width: max-content; }
  .pic { background: var(--kit-stage); border-radius: 20px; overflow: hidden; position: relative; }
  .big { font-weight: 650; letter-spacing: -0.035em; line-height: 1.04; }
  .by { display: flex; align-items: center; gap: 22px; } .by b { font-weight: 650; font-size: 34px; letter-spacing: -0.02em; line-height: 40px; padding-left: 22px; border-left: 2px solid var(--kit-line-strong); }
  .wide { display: grid; grid-template-columns: 1.08fr 1fr; align-items: center; gap: 56px; padding: 0 64px; } .wide .big { margin-top: 40px; font-size: 58px; } .wide .lede { margin-top: 24px; font-size: 25px; line-height: 1.45; }
  .wide .proof > img { padding-inline: 20px; } .wide .answer { padding: 24px 26px; font-size: 20px; } .wide .answer .level { font-size: 18px; padding: 5px 12px; } .wide .where { font-size: 17px; margin-top: 10px; }
  .chat { width: 1280px; padding: 40px 48px 44px; } .ask { display: table; margin-left: auto; padding: 12px 20px; border-radius: 12px; background: var(--kit-raised); font: 400 20px/1.5 var(--kit-mono); }
  .chat ol { margin-top: 26px; display: grid; gap: 14px; } .chat .answer { font-size: 22px; line-height: 1.45; padding: 22px 26px; } .chat .where { font-size: 17px; margin-top: 8px; } .chat .first { font-size: 24px; font-weight: 600; margin-top: 8px; }
  .phone.wide { grid-template-columns: 1fr; gap: 26px; padding: 44px 36px 40px; } .phone.wide .big { margin-top: 30px; font-size: 57px; } .phone .answer, .phone.chat .answer { font-size: 25px; } .phone .where, .phone.chat .where { font-size: 20px; } .phone.wide .proof > img { width: 82%; }
  .phone.chat { width: 640px; padding: 32px 30px; } .phone .ask { font-size: 24px; } .phone.chat .first { font-size: 28px; }
  .tile { width: 400px; height: 250px; display: grid; place-items: end center; } .tile img { width: 340px; }
`;
const answer = ([what, where]) => `<div class="answer"><p>${h(what.replace(/^\d+\. /, ''))}</p><p class="where">${h(where)}</p></div>`;
const first = answer(found[0]).replace('<p>', '<p class="mark"><span class="level critical">Malicious release</span></p><p>');
const wide = (w, hgt, more = '', style = '') => `<div class="pic wide ${more}" style="width:${w}px;height:${hgt}${style}"><div><p class="by"><img src="/brand/lockup-dark.svg" alt="" width="172" height="44"><b>Wire</b></p><p class="big">Does anything today affect your project?</p><p class="lede">A free daily check for the AI tools you build with. It sends nothing about your project.</p></div><div class="proof"><img src="/brand/hero.svg" alt="">${first}</div></div>`;

const browser = await chromium.launch();
const draw = async (file, body, scale) => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: scale });
  await page.goto(`${at}/robots.txt`);
  await page.setContent(`<!doctype html><link rel="stylesheet" href="${at}/kit-tokens.css"><link rel="stylesheet" href="${at}/style.css"><style>${css}</style>${body.replaceAll('src="/', `src="${at}/`)}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.pic').screenshot({ path: file, omitBackground: true });
  await page.close();
};
const news = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto(`${at}/`, { waitUntil: 'networkidle' });
  const [a, b] = await page.evaluate(() => { document.querySelector('.bar').style.position = 'static'; scrollTo(0, 0); return ['security', 'shutdowns'].map((id) => document.getElementById(id).getBoundingClientRect()).map((r, i) => (i ? r.bottom : r.top)); });
  await page.screenshot({ path: path.join(out, 'news.png'), fullPage: true, clip: { x: 40, y: a + 1, width: 1200, height: b - a - 1 } });
  await page.close();
};
fs.mkdirSync(out, { recursive: true });
await Promise.all([
  draw(path.join(out, 'banner.png'), wide(1280, '540px'), 1.5),
  draw(path.join(out, 'banner-phone.png'), wide(640, 'auto', 'phone'), 1.5),
  draw(path.join(root, 'site/card.png'), wide(1200, '630px', '', ';border-radius:0'), 1),
  ...[['check', ''], ['check-phone', ' phone']].map(([name, more]) => draw(path.join(out, `${name}.png`), `<div class="pic chat${more}"><p class="ask">/wire:check</p><p class="first">3 things affect this project</p><ol>${found.map((f) => `<li>${answer(f)}</li>`).join('')}</ol></div>`, 1.5)),
  ...['security', 'shutdowns', 'releases', 'research'].map((n) => draw(path.join(out, `${n}.png`), `<div class="pic tile"><img src="/brand/${n}.svg" alt=""></div>`, 1.5)),
  news(),
]);
await browser.close(); server.close();
