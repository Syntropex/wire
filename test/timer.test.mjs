import { test } from 'node:test';
import assert from 'node:assert/strict';
import timer, { hourly, start } from '../timer/worker.mjs';
import { letter, problems, status } from '../timer/watch.mjs';

const github = (...answers) => {
  const calls = [];
  const send = async (url, init) => { calls.push({ url, init }); const a = answers.shift(); if (a instanceof Error) throw a; return new Response(null, { status: a }); };
  return { calls, send };
};

test('the timer asks GitHub to run the feed on main, with its key', async () => {
  const g = github(204);
  assert.equal((await start('k', { send: g.send })).status, 204);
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
  assert.equal((await start('k', { send: back.send, wait: 0 })).status, 204);
  const cut = github(new TypeError('cut off'), 204);
  assert.equal((await start('k', { send: cut.send, wait: 0 })).status, 204);
  const down = github(503, 503, 204);
  await assert.rejects(start('k', { send: down.send, wait: 0 }), /answered 503/);
  assert.equal(down.calls.length, 2);
});

test('the timer does not repeat a refusal, and never puts the key in what it says', async () => {
  const g = github(401, 204);
  await assert.rejects(start('very-secret', { send: g.send, wait: 0 }), (e) => /answered 401/.test(e.message) && !e.message.includes('very-secret'));
  assert.equal(g.calls.length, 1);
});


const HOUR = 3_600_000, T0 = Date.parse('2027-01-05T00:13:00Z');
// Every hour of `days` days, as the timer would see them, and what it would write in each.
const run = (days, see) => Array.from({ length: days * 24 }, (_, h) => ({ h, said: problems({ now: T0 + h * HOUR, ...see(h) }) })).filter((r) => r.said.length);
const fine = { ok: true, last: new Date(T0).toISOString() };
const fresh = (h, sources = { OSV: fine }) => ({ site: { updated: new Date(T0 + h * HOUR - 55 * 60_000).toISOString(), sources } });

test('nothing is written while Wire updates, even if one update is late or a source misses a few', () => {
  assert.deepEqual(run(10, (h) => fresh(h)), []);
  assert.deepEqual(run(1, () => ({ site: { updated: new Date(T0 + 19 * HOUR).toISOString(), sources: {} } })), []);
  assert.deepEqual(run(0.95, (h) => fresh(h, { Bluesky: { ok: false, last: new Date(T0).toISOString() } })), []);
});

test('when Wire stops, the owner hears once after 6 hours and then once a day', () => {
  const said = run(3, () => ({ site: { updated: new Date(T0 - 55 * 60_000).toISOString(), sources: { OSV: { ok: false, last: new Date(T0 - HOUR).toISOString() } } } }));
  assert.deepEqual(said.map((r) => r.h), [6, 30, 54]);
  assert.ok(said.every((r) => r.said.length === 1));
  assert.match(said[0].said[0], /not updated for 6 hours/);
  assert.match(said[2].said[0], /not updated for 2 days/);
});

test('one quiet source is told after a day and then once a week, by name', () => {
  const said = run(17, (h) => fresh(h, { OSV: fine, Mastodon: { ok: false, last: new Date(T0).toISOString() } }));
  assert.deepEqual(said.map((r) => r.h), [24, 192, 360]);
  assert.match(said[0].said[0], /^Mastodon has not answered for 24 hours/);
  assert.equal(run(2, (h) => fresh(h, { New: { ok: false, last: null } })).length, 2);
});

test('a site that cannot be read, a refused key and a key about to end are all told, and not every hour', () => {
  assert.equal(run(1, () => ({ site: { error: 'it answered 500' } })).length, 4);
  const refused = run(2, (h) => ({ ...fresh(h), refused: 'GitHub answered 401' }));
  assert.equal(refused.length, 2);
  assert.match(refused[0].said[0], /answered 401.*Make a new one/);
  const ends = run(30, (h) => ({ ...fresh(h), expires: '2027-01-25 20:00:00 UTC' }));
  assert.deepEqual(ends.map((r) => r.said[0].match(/in \d+ days?|today/)[0]), ['in 14 days', 'in 7 days', 'in 3 days', 'in 1 day', 'today']);
  assert.deepEqual(run(30, (h) => ({ ...fresh(h), expires: null })), []);
});

test('the site is read twice before it counts as down, and an answer that is not the status is a problem', async () => {
  const answers = (...list) => async () => { const a = list.shift(); if (a instanceof Error) throw a; return a; };
  const good = () => Response.json({ updated: '2027-01-05T00:00:00Z', sources: {} });
  assert.equal((await status({ send: answers(new TypeError('cut'), good()), wait: 0 })).updated, '2027-01-05T00:00:00Z');
  assert.match((await status({ send: answers(new Response('', { status: 503 }), new Response('', { status: 503 })), wait: 0 })).error, /answered 503/);
  assert.match((await status({ send: answers(Response.json({}), Response.json(null)), wait: 0 })).error, /does not say when/);
  assert.match((await status({ send: answers(new Response('<html>'), new Response('<html>')), wait: 0 })).error, /could not be read/);
});

test('the letter goes to the owner, names the problem and carries no key', async () => {
  const sent = [], env = { GITHUB_KEY: 'very-secret', WARN_TO: 'owner@example.com', EMAIL: { send: async (m) => { sent.push(m); } } };
  const world = (github, updated) => ({ wait: 0, send: async (url) => (url.startsWith('https://api.github.com/') ? new Response(null, { status: github }) : Response.json({ updated, sources: {} })) });
  assert.equal((await hourly(T0, env, world(204, new Date(T0 - HOUR).toISOString()))).warned, 0);
  assert.equal(sent.length, 0);
  // GitHub refuses, so nothing has updated: both are in one letter, and the run still counts as failed.
  await assert.rejects(hourly(T0, env, world(401, new Date(T0 - 6.5 * HOUR).toISOString())), /answered 401/);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'owner@example.com');
  assert.equal(sent[0].subject, 'Wire: 2 things need a look');
  assert.match(sent[0].text, /not updated for 6 hours[^]*answered 401/);
  assert.ok(!JSON.stringify(sent).includes('very-secret'));
  assert.equal(letter(['Wire has not updated for 6 hours. The site says so.']).subject, 'Wire: it has not updated for 6 hours');
  assert.equal(letter(["Wire's site has a problem: it answered 500."]).subject, 'Wire: the site has a problem');
  assert.equal(letter(['Mastodon has not answered for 24 hours. The rest of Wire is still updating.']).subject, 'Wire: Mastodon has not answered for 24 hours');
});

test('the timer fails out loud without a key or an address, and answers no visitor', async () => {
  await assert.rejects(start(undefined), /GITHUB_KEY is not set/);
  const ok = { wait: 0, send: async (url) => (url.startsWith('https://api.github.com/') ? new Response(null, { status: 204 }) : Response.json({ updated: new Date(T0).toISOString(), sources: {} })) };
  await assert.rejects(hourly(T0, { GITHUB_KEY: 'k' }, ok), /WARN_TO is not set/);
  assert.equal(timer.fetch, undefined);
});
