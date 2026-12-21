import test from 'node:test';
import assert from 'node:assert/strict';
import { home, left } from '../src/pages.mjs';

test('the countdown', () => {
  const now = Date.parse('2026-12-21T23:59:00Z');
  assert.deepEqual(['2027-01-14', '2026-12-22', '2026-12-21', '2026-12-20'].map((d) => left(d, now).text), ['24 days left', '1 day left', 'Today', 'Gone']);
});

const item = (over) => ({ id: 'x', section: 'research', severity: null, title: 'T', action: null, date: '2026-12-20T00:00:00Z', source: 'https://example.org/', ...over });
const page = (all) => home({ all, status: { updated: '2026-12-21T22:00:00Z' }, missing: [], tools: [], servers: 1, site: 'https://x.example', example: [{ type: 'hole', eco: 'PyPI', name: 'a', version: '1', where: 'uv.lock', malicious: true, count: 1, kind: 'malicious code', severity: 'critical', fixed: null, avoid: [], url: 'https://osv.dev/' }] });

test('nothing from outside becomes markup, and only web addresses are linked', () => {
  assert.doesNotMatch(page([item({ title: '<script>alert(1)</script>' })]), /<script>alert/);
  assert.throws(() => page([item({ source: 'javascript:alert(1)' })]), /not a web address/);
});

test('a shutdown says its date once', () => {
  const html = page([item({ section: 'shutdowns', ends: '2099-01-14', title: 'OpenAI shuts down m on January 14, 2099', action: 'OpenAI suggests n.' })]);
  assert.equal(html.split('January 14, 2099').length, 2);
});
