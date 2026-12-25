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

const FONTS = '<link rel="stylesheet" href="/style.css">';
const css = `body { width: max-content; overflow: visible; background: transparent; }
  .pic { width: 1280px; background: #e9eeff; border-radius: 26px; padding: 40px 48px 44px; } .ask { display: table; margin: 0 0 26px auto; padding: 12px 20px; border-radius: 12px; background: #1238e6; color: #fff; font: 600 20px/1.5 var(--mono); }
  .first { font: 900 44px/1 Anybody; font-stretch: 125%; letter-spacing: -.02em; margin-bottom: 24px; } ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
  li { background: #fff; border-left: 14px solid #d9150b; border-radius: 12px; padding: 20px 24px; font-size: 22px; line-height: 1.4; } .where { font: 500 17px/1.5 var(--mono); margin-top: 8px; }
  .phone { width: 640px; padding: 32px 26px; } .phone li { font-size: 25px; } .phone .where { font-size: 21px; } .phone .ask { font-size: 24px; } .phone .first { font-size: 38px; }`;
const said3 = (more) => `<div class="pic${more}"><p class="ask">/wire:check</p><p class="first">3 things affect this project</p><ol>${found.map(([what, where]) => `<li>${h(what.replace(/^\d+\. /, ''))}<p class="where">${h(where)}</p></li>`).join('')}</ol></div>`;

// What hangs on the wire in the pictures that stay: what Wire follows, and warnings that will still be true next year.
const HUNG = [
  { s: 'lit', c: 'ink', n: ['Coding agents'], t: '' },
  { s: 'smashed', c: 'red', n: ['litellm 1.82.8'], t: 'Malicious release', m: 1 },
  { s: 'lit', c: 'ink', n: ['MCP servers'], t: '', m: 1 },
  { s: 'dim', c: 'red', n: ['gpt-4o'], t: 'Ends 2027', m: 1 },
  { s: 'lit', c: 'ink', n: ['AI libraries'], t: '' },
  { s: 'cracked', c: 'red', n: ['openclaw', 'before 2026.7.1'], t: 'Known hole' },
  { s: 'lit', c: 'ink', n: ['Agent', 'frameworks'], t: '' },
];
const browser = await chromium.launch();
/** The page's own first screen, without its buttons and menu. */
const first = async (file, width, height, scale, more = '') => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  await page.route(`${at}/`, async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, headers: { 'content-type': 'text/html' }, body: (await r.text()).replace(/data-line="[^"]*"/, () => `data-line="${h(JSON.stringify(HUNG))}"`) }); });
  await page.goto(`${at}/`);
  await page.addStyleTag({ content: `.bar nav, .start, .ctl, .stale, .urgent, .add, .news, #trust { display: none !important; } h1 { font-size: ${width > 600 ? 84 : 54}px !important; max-width: 1000px; } .say > p { max-width: 760px !important; } .toy { height: 330px !important; } ${more}` });
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(900);
  await page.screenshot({ path: file });
  await page.close();
};
const draw = async (file, body) => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.5 });
  await page.route(`${at}/picture`, (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html>${FONTS}<style>${css}</style>${body}` }));
  await page.goto(`${at}/picture`); await page.evaluate(() => document.fonts.ready);
  await page.locator('.pic').screenshot({ path: file, omitBackground: true });
  await page.close();
};
const news = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto(`${at}/`); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(900);
  const [top, bottom] = await page.evaluate(() => { document.querySelector('.bar').style.position = 'static'; scrollTo(0, 0); return [document.getElementById('urgent').getBoundingClientRect().top + 8, document.getElementById('urgent').getBoundingClientRect().bottom + 16]; });
  await page.screenshot({ path: path.join(out, 'news.png'), fullPage: true, clip: { x: 0, y: top, width: 1280, height: bottom - top } });
  await page.close();
};
fs.mkdirSync(out, { recursive: true });
await Promise.all([
  first(path.join(out, 'banner.png'), 1280, 640, 1.5), first(path.join(out, 'banner-phone.png'), 430, 520, 2), first(path.join(root, 'site/card.png'), 1200, 630, 1, '.toy { margin-top: -34px !important; }'),
  draw(path.join(out, 'check.png'), said3('')), draw(path.join(out, 'check-phone.png'), said3(' phone')), news(),
]);
await browser.close(); server.close();
