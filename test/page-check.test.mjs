// The check in the page, and what hangs on its wire.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { file, follow, join, open, read, run, wanted } from '../site/check.js';
import { choose, label, pieces } from '../site/pieces.js';
import { inspect } from '../plugin/skills/check/project.mjs';
import { clean, compareAll } from '../plugin/skills/check/check.mjs';
import { clear, grouped, hang, inBrowser, urgent } from '../src/line.mjs';

const URL_ = 'https://osv.dev/vulnerability/X';
const raw = {
  wire: 1, updated: '2026-12-24T12:00:00Z', staleAfterHours: 6, missing: [],
  tools: [{ eco: 'npm', name: 'openai' }, { eco: 'PyPI', name: 'openai' }, { eco: 'PyPI', name: 'litellm' }, { eco: 'npm', name: 'openclaw' }],
  advisories: [
    { id: 'MAL-2026-0001', eco: 'PyPI', name: 'litellm', severity: 'critical', kind: 'malicious code', malicious: true, versions: ['1.82.8'], url: URL_ },
    { id: 'GHSA-aaaa-bbbb-cccc', eco: 'PyPI', name: 'litellm', severity: 'high', kind: 'a permissions hole', ranges: [{ from: '0', fixed: '1.90.0' }], url: URL_ },
    { id: 'GHSA-aaaa-bbbb-dddd', eco: 'npm', name: 'openclaw', severity: 'high', kind: 'command injection', ranges: [{ from: '0', fixed: '2.0.0' }], url: URL_ },
  ],
  models: [{ provider: 'OpenAI', id: 'gpt-4o', date: '2027-01-14', replacements: ['gpt-6-luna'], url: 'https://developers.openai.com/api/docs/deprecations' }],
  dropped: [{ eco: 'npm', name: 'old-server', url: 'https://www.npmjs.com/package/old-server' }],
};
const now = Date.parse('2026-12-24T13:00:00Z'), feed = open(raw);
const ask = (text) => run(read(text, feed), feed, now);

test('a pasted list: what is bad, what cannot be told, what is clean and what is not followed', () => {
  const r = ask('litellm==1.82.8\nopenclaw@1.0.0\nopenai==3.0.0\nnumpy==2.3.1\ngpt-4o\n');
  assert.deepEqual(r.bad.map((b) => b.name ?? b.id), ['litellm', 'gpt-4o', 'openclaw']);
  assert.equal(r.bad[0].fixed, '1.90.0');
  assert.equal(r.bad[1].left, 21);
  assert.deepEqual([r.clean, r.outside], [['openai'], ['numpy']]);
  assert.deepEqual(ask('litellm').maybe.map((m) => m.name), ['litellm']);
  assert.deepEqual(ask('litellm>=1.95').clean, ['litellm >=1.95']);
  assert.deepEqual(ask('{"dependencies":{"openclaw":"^1.2.0","old-server":"1.0.0"}}').bad.map((b) => b.type), ['dropped']);
});

test('what is worst comes first, and the fix is the same, as in the daily check', () => {
  // The feed leaves out what is false, and lists holes in no order.
  const worse = { ...raw, advisories: [{ id: 'GHSA-aaaa-bbbb-eeee', eco: 'PyPI', name: 'litellm', severity: 'critical', kind: 'a login bypass', exploited: true, ranges: [{ from: '0', fixed: '1.95.0' }], url: URL_ }, raw.advisories[1], raw.advisories[0]] };
  const own = open(worse), here = run(read('litellm==1.82.8', own), own, now).bad[0];
  const theirs = compareAll(clean(worse), { packages: [{ eco: 'PyPI', name: 'litellm', version: '1.82.8', where: 'x' }], servers: [], models: [] }, { now }).found[0];
  assert.equal(theirs.malicious, true);
  assert.deepEqual([here.list[0].malicious, here.list.length, here.list[0].kind, here.fixed, here.avoid], [theirs.malicious, theirs.count, theirs.kind, theirs.fixed, theirs.avoid]);
});

test('something that is not a list, or not the feed, is never compared', () => {
  assert.equal(read('{ "dependencies": ', feed).broken, true);
  for (const bad of [null, {}, { ...raw, wire: 2 }, { ...raw, advisories: [] }, { ...raw, updated: 'soon' }]) assert.throws(() => open(bad), /not the feed/);
});

test('MCP settings, and which servers are followed', () => {
  const own = open(raw), text = JSON.stringify({ mcpServers: { a: { command: 'npx', args: ['-y', '@x/server@1.2.3'], env: { KEY: 'secret' } }, b: { command: 'uvx', args: ['Some_Server==2.0'] } } });
  assert.deepEqual(run(read(text, own), own, now).outside, ['@x/server', 'Some_Server']);
  follow(own, ['npm:@x/server', 'pypi:some-server']);
  assert.deepEqual(run(read(text, own), own, now).clean, ['@x/server', 'Some_Server']);
});

test('the page reads each lock file as the daily check does', () => {
  const files = {
    'yarn.lock': '# yarn lockfile v1\n\n\n"@a/b@^1.0.0", "@a/b@^1.1.0":\n  version "1.2.3"\n  resolved "x"\n\nopenclaw@^1.0.0:\n  version "1.0.5"\n',
    'pnpm-lock.yaml': "lockfileVersion: '9.0'\n\npackages:\n\n  '@a/b@1.2.3':\n    resolution: {integrity: x}\n\n  openclaw@1.0.5:\n    resolution: {integrity: x}\n",
    'uv.lock': 'version = 1\n\n[[package]]\nname = "litellm"\nversion = "1.82.8"\nsource = { registry = "x" }\n\n[[package]]\nname = "openai"\nversion = "3.0.0"\n',
    'bun.lock': '{\n  "lockfileVersion": 1,\n  "workspaces": {\n    "": { "name": "x" },\n  },\n  "packages": {\n    "@a/b": ["@a/b@1.2.3", "", {}, "sha512-x"],\n    "openclaw": ["openclaw@1.0.5", "", {}, "sha512-x"],\n  }\n}\n',
    'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'x' }, 'node_modules/@a/b': { version: '1.2.3' }, 'node_modules/@a/b/node_modules/openclaw': { version: '1.0.5' } } }, null, 2),
    'Pipfile.lock': JSON.stringify({ _meta: {}, default: { litellm: { version: '==1.82.8' } }, develop: { openai: { version: '==3.0.0' } } }, null, 2),
  };
  for (const [name, text] of Object.entries(files)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-')); fs.writeFileSync(path.join(dir, name), text);
    const theirs = inspect(dir, { models: new Set(), home: null }).packages.map((p) => `${p.eco}:${p.name}@${p.version}`).sort();
    fs.rmSync(dir, { recursive: true });
    for (const t of [text, text.replaceAll('\n', '\r\n')]) assert.deepEqual(read(t, feed).packages.map((p) => `${p.eco}:${p.name}@${p.spec}`).sort(), theirs, name);
    assert.equal(theirs.length, 2, name);
  }
});

test('a pyproject.toml: the project, its extras, its groups and Poetry', () => {
  const r = read('[build-system]\nrequires = ["hatchling"]\n\n[project]\nname = "x"\nkeywords = ["ai"]\ndependencies = [\n  "litellm==1.82.8",\n  "openai[voice]>=3",\n]\n\n[dependency-groups]\ndev = ["pytest"]\n\n[tool.poetry.dependencies]\npython = "^3.12"\nmistralai = "^3.1"\n', feed);
  assert.deepEqual(r.packages.map((p) => `${p.name} ${p.spec}`), ['litellm ==1.82.8', 'openai >=3', 'pytest null', 'mistralai null']);
});

test('a file is read by its name: code, a Dockerfile, a workflow, a notebook and a Deno lock file, as the daily check reads them', () => {
  const files = {
    'src/chat.py': 'import litellm\nclient = OpenAI()\nmodel = "gpt-4o"\n',
    'web/page.ts': 'import A from "npm:openclaw@1.0.5";\nconst model = "openai/gpt-4o";\n',
    'Dockerfile': 'FROM python:3.13\nRUN pip install --no-cache-dir litellm==1.82.8 && npm i -g openclaw@1.0.5\n',
    '.github/workflows/ci.yml': 'jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: pip install litellm==1.82.8\n',
    'x.ipynb': JSON.stringify({ cells: [{ cell_type: 'code', source: ['!pip install litellm==1.82.8\n'] }] }),
    'deno.lock': JSON.stringify({ version: '5', npm: { 'openclaw@1.0.5_zod@4.0.0': { integrity: 'x' } } }),
    'config.yaml': 'llm:\n  model: gpt-4o\n',
  };
  for (const [name, text] of Object.entries(files)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-')); fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text);
    const theirs = inspect(dir, { models: new Set(feed.models.keys()), home: null }); fs.rmSync(dir, { recursive: true });
    const mine = file(name, text, feed);
    assert.deepEqual(mine.packages.map((p) => `${p.eco}:${p.name}@${p.spec}`).sort(), theirs.packages.map((p) => `${p.eco}:${p.name}@${p.version}`).sort(), name);
    assert.deepEqual([...mine.at].map(([id, where]) => `${id} ${where}`), theirs.models.map((m) => `${m.id} ${m.where}:${m.line}`), name);
    assert.ok(theirs.packages.length + theirs.models.length, name);
  }
  assert.deepEqual(read(files.Dockerfile, feed).packages.map((p) => p.name), ['litellm', 'openclaw'], 'and when it is pasted');
});

test('several files: what the lock file says is installed counts, and each answer says where it was found', () => {
  const lock = JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/openclaw': { version: '2.1.0' } } });
  const r = run(join([file('package.json', '{"dependencies":{"openclaw":"^1.0.0"}}', feed), file('package-lock.json', lock, feed), file('api/requirements.txt', 'litellm==1.82.8\n', feed), file('api/chat.py', 'model = "gpt-4o"\n', feed)]), feed, now);
  assert.deepEqual(r.bad.map((b) => [b.name ?? b.id, b.where]), [['litellm', 'api/requirements.txt'], ['gpt-4o', 'api/chat.py:1']]);
  assert.deepEqual([r.clean, r.maybe], [['openclaw 2.1.0'], []]);
});

test('which files of a folder are opened: never a .env file', () => {
  for (const no of ['.env', 'a/.env.local', 'a/.ENV.py', 'photo.png', 'notes.md']) assert.equal(wanted(no), 0, no);
  for (const yes of ['uv.lock', 'a/package.json', 'requirements/dev.txt', 'Dockerfile.gpu', 'a/b.tsx', '.github/workflows/x.yml']) assert.ok(wanted(yes), yes);
});

test('the check’s own code, as the page loads it, asks Node for nothing and answers the same', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-')), own = await import('../plugin/skills/check/commands.mjs');
  for (const n of ['versions', 'commands']) fs.writeFileSync(path.join(dir, `${n}.mjs`), inBrowser(fs.readFileSync(new URL(`../plugin/skills/check/${n}.mjs`, import.meta.url), 'utf8')));
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'commands.mjs'), 'utf8'), /node:/);
  const here = await import(path.join(dir, 'commands.mjs')), text = 'RUN /usr/bin/pip3 install x==1.0\nRUN /bin/bash -lc "npm i y@2.0.0"\nRUN npx -y z@3.0.0\n';
  assert.deepEqual(here.installs(text), own.installs(text)); assert.equal(here.installs(text).length, 3);
  fs.rmSync(dir, { recursive: true });
  assert.throws(() => inBrowser("import fs from 'node:fs';\n"), /needs Node/);
});

const tools = [{ slug: 'litellm', name: 'LiteLLM', npm: [], pypi: ['litellm'] }, { slug: 'openclaw', name: 'OpenClaw', npm: ['openclaw'], pypi: [] }, { slug: 'openai', name: 'OpenAI SDK', npm: ['openai'], pypi: [] }];
const release = (tool, name, version) => ({ section: 'releases', tool, packages: [{ eco: 'npm', name }], version, title: `${tool} ${version}`, date: '2026-12-23T00:00:00Z' });

test('the red things on the wire are the urgent ones, in the same order, and nothing bad is hung up as good', () => {
  const all = [
    { id: 'MAL-2026-0001', section: 'security', tool: 'litellm', severity: 'critical', malicious: true, packages: [{ eco: 'PyPI', name: 'litellm' }], title: 'Malicious code was published in LiteLLM (litellm), version 1.82.8', action: 'If you installed it, remove it.', date: '2026-12-22', source: URL_ },
    { section: 'shutdowns', title: 'OpenAI shuts down gpt-4o', ends: '2027-01-14', models: [{ id: 'gpt-4o', replacements: ['gpt-6-luna'] }], action: 'x', source: URL_ },
    release('openai', 'openai', '7.0.0'), release('openclaw', 'openclaw', '1.0.0'),
  ];
  const own = clean(raw), first = urgent({ all, feed: own, tools }, now), l = hang({ all, feed: own, urgent: first }, now);
  assert.equal(first[0].act, 'If you installed it, remove it. If you still need it, use 1.90.0.');
  assert.deepEqual(l.map((i) => [i.c, i.say]), [
    ['red', 'litellm 1.82.8 has malicious code in it. Use 1.90.0 instead.'], ['red', 'gpt-4o shuts down on Jan 14. Its maker suggests gpt-6-luna.'], ['ink', 'openai 7.0.0 came out on Dec 23. Nothing is listed against it.'],
  ]);
  assert.deepEqual(choose(l, 3).map((i) => i.c), ['red', 'ink', 'red']);
});

test('what a person checked hangs in the order of the answers, and nothing goes up instead when there is no fix', () => {
  const own = open({ ...raw, advisories: [...raw.advisories, { id: 'GHSA-aaaa-bbbb-hhhh', eco: 'npm', name: 'openai', severity: 'low', kind: 'a leak', ranges: [{ from: '0' }], url: URL_ }] });
  const r = run(read('litellm==1.82.8\nopenclaw@2.1.0\nopenai@3.0.0\ngpt-4o\nold-server@1.0.0\nlitellm', own), own, now), l = pieces(r, now);
  assert.deepEqual(l.map((i) => [i.n[0], i.c, i.fix?.n.at(-1) ?? null]), [['litellm 1.82.8', 'red', 'litellm 1.90.0'], ['gpt-4o', 'red', 'gpt-6-luna'], ['old-server', 'red', null], ['openai 3.0.0', 'red', null], ['litellm', 'white', null], ['openclaw 2.1.0', 'ink', null]]);
  assert.deepEqual(l.slice(0, r.bad.length).map((i) => i.c), r.bad.map(() => 'red'));
  assert.deepEqual([choose(l, 7).length, choose(l, 5).map((i) => i.c), choose(l.slice(0, 4), 3).length, choose([], 7)], [6, ['red', 'white', 'red', 'ink', 'red'], 3, []]);
});

test('a long name fits: on two lines, and without its scope', () => {
  assert.deepEqual(['gpt-4o', 'claude-opus-5-6', 'abcdefghijklmnop', '@modelcontextprotocol/server-filesystem'].map(label), [['gpt-4o'], ['claude', '-opus-5-6'], ['abcdefghijklmn…'], ['server', '-filesystem']]);
});

test('what is urgent: several holes in one package are one thing to do, and the version named has none of them', () => {
  const hole = (id, fixed, severity) => ({ id, eco: 'npm', name: 'openclaw', severity, kind: 'a security hole', ranges: [{ from: '0', fixed }], url: URL_ });
  const own = clean({ ...raw, advisories: [hole('GHSA-aaaa-bbbb-ffff', '2.0.0', 'high'), hole('GHSA-aaaa-bbbb-gggg', '2.5.0', 'medium')] });
  const news = (fixed, severity) => ({ section: 'security', tool: 'openclaw', severity, packages: [{ eco: 'npm', name: 'openclaw' }], title: 'A security hole in OpenClaw', action: `Update to ${fixed} or later.`, date: '2026-12-20', source: URL_ });
  const all = [news('2.0.0', 'high'), news('2.5.0', 'medium'), { section: 'shutdowns', title: 'gone', ends: '2026-12-20', models: [{ id: 'old' }] }, { section: 'shutdowns', title: 'OpenAI shuts down gpt-4o', ends: '2027-01-14', models: [{ id: 'gpt-4o' }], action: 'x', source: URL_ }];
  assert.deepEqual(urgent({ all, feed: own, tools }, now).map((i) => [i.name, i.what, i.act]), [
    ['openclaw', '2 new holes in OpenClaw, the worst rated high.', 'Update to 2.5.0 or later.'], ['gpt-4o', 'OpenAI shuts down gpt-4o.', 'x'],
  ]);
  const open_ = clean({ ...raw, advisories: [hole('GHSA-aaaa-bbbb-ffff', '2.0.0', 'high'), { ...hole('GHSA-aaaa-bbbb-gggg', null, 'high'), ranges: [{ from: '0' }] }] });
  assert.equal(clear(open_, { eco: 'npm', name: 'openclaw' }, '2.0.0', now), null, 'no version is named while one hole has no fix');
  assert.deepEqual(urgent({ all: [], feed: own, tools }, now), []);
  const lone = { ...news('1.0.0', 'low'), tool: null, packages: [{ eco: 'npm', name: 'openai' }] };
  assert.deepEqual(grouped({ all: [lone, news('2.5.0', 'medium'), news('2.0.0', 'high')], feed: own, tools }, now).map((i) => [i.title, i.severity, i.action, i.same?.length]), [
    ['2 holes in OpenClaw', 'high', 'Update to 2.5.0 or later.', 2], ['A security hole in OpenClaw', 'low', 'Update to 1.0.0 or later.', undefined],
  ]);
});
