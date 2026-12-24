import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { home, left } from '../src/pages.mjs';
import { ADD, PROMPT, TRY } from '../src/setup.mjs';

test('the countdown', () => {
  const now = Date.parse('2026-12-21T23:59:00Z');
  assert.deepEqual(['2027-01-14', '2026-12-22', '2026-12-21', '2026-12-20'].map((d) => left(d, now).text), ['24 days left', '1 day left', 'Today', 'Gone']);
});

const item = (over) => ({ id: 'x', section: 'research', severity: null, title: 'T', action: null, date: '2026-12-20T00:00:00Z', source: 'https://example.org/', ...over });
const page = (all, urgent = []) => home({ all, status: { updated: '2026-12-21T22:00:00Z' }, missing: [], line: [], tools: [], servers: 1, site: 'https://x.example', urgent });

test('nothing from outside becomes markup, and only web addresses are linked', () => {
  assert.doesNotMatch(page([item({ title: '<script>alert(1)</script>' })]), /<script>alert/);
  assert.throws(() => page([item({ source: 'javascript:alert(1)' })]), /not a web address/);
});

test('a shutdown says its date once', () => {
  const html = page([item({ section: 'shutdowns', ends: '2099-01-14', title: 'OpenAI shuts down m on January 14, 2099', action: 'OpenAI suggests n.' })]);
  assert.equal(html.split('January 14, 2099').length, 2);
});

test('what is urgent and how to set it up come before the news', () => {
  const html = page([item({})], [{ name: '<b>', what: 'A.', act: 'B.', source: 'https://osv.dev/x', date: '2026-12-20T00:00:00Z' }, { name: 'gpt-4o', what: 'C.', act: 'D.', source: 'https://example.org/', ends: '2099-01-14' }]);
  const at = ['data-copy-from="setup"', 'id="check"', 'id="urgent"', '&#60;b&#62;', 'gpt-4o</b>', 'id="add"', 'id="news"', 'id="trust"', '</main>'].map((s) => html.indexOf(s));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? 0)), String(at));
  assert.throws(() => page([], [{ name: 'x', what: 'x', act: 'x', source: 'javascript:x', date: '2026-12-20T00:00:00Z' }]), /not a web address/);
});

test('the bar leads to Syntropex and to Wire, and a shared link has its picture', () => {
  const html = page([]);
  assert.match(html, /<header class="bar">.*?<a class="lab" href="https:\/\/syntropex\.tech\/">.*?alt="Syntropex home page".*?<a class="name" href="\/">Wire<\/a>/s);
  assert.match(html, /property="og:image" content="https:\/\/x\.example\/card\.png"/);
  const png = fs.readFileSync(new URL('../site/card.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

test('every picture and file the README points to is there', () => {
  const root = new URL('../', import.meta.url), readme = fs.readFileSync(new URL('README.md', root), 'utf8');
  const local = [...readme.matchAll(/(?:src(?:set)?="|\]\()(?!https?:|#)([^")]+)/g)].map((m) => m[1]);
  assert.ok(local.length > 6);
  for (const file of local) assert.ok(fs.existsSync(new URL(file, root)), file);
  assert.doesNotMatch(readme, /<img(?![^>]*alt="[^"]+")/);
});

test('the setup prompt is whole on the page and in the README, and names every way to add Wire', () => {
  const plain = page([]).match(/<pre id="setup"[^>]*>([^]*?)<\/pre>/)[1].replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  assert.equal(plain, PROMPT);
  assert.ok(fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8').includes(`\n${PROMPT}\n`));
  for (const command of Object.values(ADD).flat()) assert.ok(PROMPT.includes(`\`${command}\``), command);
  assert.match(PROMPT, /Change nothing in my project without asking/);
  assert.match(PROMPT, /don't ask me to paste its files/);
});

test('the page and the README give the one-line command, and say how Wire sits beside Dependabot', () => {
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(page([]), new RegExp(`data-copy="${TRY}"`));
  assert.ok(readme.includes(`\n${TRY}\n`));
  for (const text of [page([]), readme]) assert.match(text, /Already use Dependabot\?[^]{0,60}Keep it\./);
});

test('no script is added to the pages on the way', () => {
  const headers = fs.readFileSync(new URL('../site/_headers', import.meta.url), 'utf8');
  for (const path of ['/', '/unconfirmed']) assert.match(headers, new RegExp(`^${path}\\n(  .*\\n)*?  Cache-Control: .*no-transform$`, 'm'), path);
});

test('security and trust comes last, and its promises hold in the code', () => {
  const html = page([]), trust = html.slice(html.indexOf('id="trust"'), html.indexOf('</main>'));
  assert.equal(trust.match(/<\/section>/g).length, 1);
  assert.ok(trust.includes('mailto:contact@syntropex.tech') && trust.includes('/plugin/skills/check"'));
  // "The check brings in no other packages."
  const pack = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.equal(pack.dependencies ?? pack.optionalDependencies ?? pack.peerDependencies, undefined);
  const dir = 'plugin/skills/check/', code = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => fs.readFileSync(dir + f, 'utf8')).join('\n');
  for (const [, from] of code.matchAll(/^import .* from '([^']+)'/gm)) assert.match(from, /^(node:|\.\/)/);
  // "Keeps one small note per project", and it changes nothing else.
  assert.equal(code.match(/\b(writeFile|appendFile|rm|unlink|rename|copyFile|createWriteStream)(Sync)?\(/g).join(), 'writeFileSync(');
  // "It sends nothing about your project": one plain request, for a public file.
  assert.equal(code.match(/\bfetch\(/g).length, 1);
  assert.doesNotMatch(code, /method:|body: JSON|https?\.request|node:(net|http|https|dgram|tls)/);
  assert.match(fs.readFileSync('site/_headers', 'utf8'), /connect-src 'self'/);
});
