import { test } from 'node:test';
import assert from 'node:assert/strict';
import timer, { start } from '../timer/worker.mjs';

const github = (...answers) => {
  const calls = [];
  const send = async (url, init) => { calls.push({ url, init }); const a = answers.shift(); if (a instanceof Error) throw a; return new Response(null, { status: a }); };
  return { calls, send };
};

test('the timer asks GitHub to run the feed on main, with its key', async () => {
  const g = github(204);
  assert.equal(await start('k', { send: g.send }), 204);
  assert.equal(g.calls.length, 1);
  assert.equal(g.calls[0].url, 'https://api.github.com/repos/Syntropex/wire/actions/workflows/feed.yml/dispatches');
  assert.equal(g.calls[0].init.method, 'POST');
  assert.equal(g.calls[0].init.headers.authorization, 'Bearer k');
  assert.ok(g.calls[0].init.headers['user-agent']);
  assert.equal(g.calls[0].init.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(g.calls[0].init.body), { ref: 'main' });
});

test('the timer tries once more when GitHub is in trouble, then says so', async () => {
  const back = github(502, 204);
  assert.equal(await start('k', { send: back.send, wait: 0 }), 204);
  const cut = github(new TypeError('cut off'), 204);
  assert.equal(await start('k', { send: cut.send, wait: 0 }), 204);
  const down = github(503, 503, 204);
  await assert.rejects(start('k', { send: down.send, wait: 0 }), /answered 503/);
  assert.equal(down.calls.length, 2);
});

test('the timer does not repeat a refusal, and never puts the key in what it says', async () => {
  const g = github(401, 204);
  await assert.rejects(start('very-secret', { send: g.send, wait: 0 }), (e) => /answered 401/.test(e.message) && !e.message.includes('very-secret'));
  assert.equal(g.calls.length, 1);
});

test('the timer fails out loud without a key, and answers no visitor', async () => {
  await assert.rejects(timer.scheduled({}, {}), /GITHUB_KEY is not set/);
  assert.equal(timer.fetch, undefined);
});
