import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { count, visit } from '../visits/worker.mjs';

const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:161.0) Gecko/20100101 Firefox/161.0';
const ask = (said, { headers = {}, method = 'POST' } = {}) => {
  const body = typeof said === 'string' ? said : JSON.stringify(said);
  return new Request('https://wire.syntropex.tech/seen', { method, headers: { origin: 'https://wire.syntropex.tech', 'user-agent': FIREFOX, 'content-length': String(body.length), ...headers }, ...(method === 'POST' && { body }) });
};
const env = { COUNT_URL: 'https://counts.example', COUNT_KEY: 'public', PAGE_VIEW_KEY: 'secret-key' };

test('a visit is counted with the page and the site it came from, and nothing else', async () => {
  assert.deepEqual(await visit(ask({ page: '/', from: 'news.ycombinator.com', ref: '' })), { p_site: 'wire.syntropex.tech', p_path: '/', p_entry: true, p_source: 'news.ycombinator.com' });
  assert.equal((await visit(ask({ page: '/', from: 'www.github.com' }))).p_source, 'github.com');
  assert.equal((await visit(ask({ page: '/', from: '' }))).p_source, 'direct');
  assert.equal((await visit(ask({ page: '/', from: 'linkedin.com', ref: 'Launch' }))).p_source, 'launch');
  // Going from one page to the other is a view, not a new visit.
  assert.deepEqual(await visit(ask({ page: '/unconfirmed.html', from: 'wire.syntropex.tech' })), { p_site: 'wire.syntropex.tech', p_path: '/unconfirmed', p_entry: false, p_source: null });
});

test('robots, other sites and anything odd are not counted', async () => {
  const fine = { page: '/', from: '' };
  for (const ua of ['', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0)', 'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/153.0', 'curl/8.5.0']) assert.equal(await visit(ask(fine, { headers: { 'user-agent': ua } })), null, ua);
  assert.equal(await visit(ask(fine, { headers: { origin: 'https://evil.example' } })), null);
  assert.equal(await visit(ask(fine, { method: 'GET' })), null);
  assert.equal(await visit(ask({ page: '/', from: 'x'.repeat(2000) })), null);
  for (const said of ['', 'null', '[]', '{', '{"page":"/wp-admin"}', '{"page":{"a":1}}']) assert.equal(await visit(ask(said)), null, said);
  assert.equal((await visit(ask({ page: '/', from: '<script>', ref: "'; drop table" }))).p_source, 'direct');
});

test('the count is sent with the key, and a counter that is down harms nothing', async () => {
  const calls = [], seen = await visit(ask({ page: '/', from: '' })), quiet = console.error;
  assert.equal(await count(seen, env, async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return Response.json(true); }), true);
  assert.equal(calls[0].url, 'https://counts.example/rest/v1/rpc/sx_page_view_add');
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['p_entry', 'p_key', 'p_path', 'p_site', 'p_source']);
  const said = [];
  console.error = (...a) => said.push(a.join(' '));
  try {
    assert.equal(await count(seen, env, async () => Response.json(false)), false);
    assert.equal(await count(seen, env, async () => new Response('no', { status: 500 })), false);
    assert.equal(await count(seen, env, async () => { throw new TypeError('down'); }), false);
  } finally { console.error = quiet; }
  assert.equal(said.length, 3);
  assert.ok(!said.join().includes('secret-key'));
});

test('the visitor always gets the same empty answer', async () => {
  const later = [], ctx = { waitUntil: (p) => later.push(p) };
  for (const r of [ask({}, { method: 'GET' }), ask('nonsense')]) {
    const answer = await worker.fetch(r, env, ctx);
    assert.equal(answer.status, 204);
    assert.equal(answer.headers.get('set-cookie'), null);
  }
  assert.equal(later.length, 0);
});
