import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, affects, isStable, normal } from '../plugin/skills/check/versions.mjs';

test('npm versions sort as semver does', () => {
  const sorted = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '1.2.0', '1.10.0'];
  for (let i = 1; i < sorted.length; i++) assert.equal(compare('npm', sorted[i - 1], sorted[i]), -1, sorted[i]);
  assert.equal(compare('npm', '1.0.0+build', 'v1.0.0'), 0);
  assert.equal(compare('npm', 'latest', '1.0.0'), null);
});

test('PyPI versions sort as PEP 440 does', () => {
  const sorted = ['1.0.dev1', '1.0a1.dev1', '1.0a1', '1.0b2', '1.0rc1', '1.0', '1.0.post1', '1.1.dev1', '1.1', '1.10', '1!0.1'];
  for (let i = 1; i < sorted.length; i++) assert.equal(compare('PyPI', sorted[i - 1], sorted[i]), -1, sorted[i]);
  assert.equal(compare('PyPI', '1.0', '1.0.0'), 0);
  assert.equal(compare('PyPI', '1.0-rc.1', '1.0rc1'), 0);
});

test('ranges: a fix is exclusive, a last affected version is inclusive', () => {
  const fixed = { ranges: [{ from: '1.90.0rc1', fixed: '1.101.0' }] };
  assert.deepEqual(affects('PyPI', '1.100.4', fixed), { hit: true, fixed: '1.101.0' });
  assert.deepEqual(affects('PyPI', '1.101.0', fixed), { hit: false });
  assert.deepEqual(affects('PyPI', '1.89.0', fixed), { hit: false });
  const last = { ranges: [{ from: '1.82.7', last: '1.82.8' }] };
  assert.equal(affects('PyPI', '1.82.8', last).hit, true);
  assert.equal(affects('PyPI', '1.82.9', last).hit, false);
});

test('several ranges give the fix for the branch in use', () => {
  const a = { ranges: [{ from: '0', fixed: '1.88.6' }, { from: '1.89.0', fixed: '1.89.7' }] };
  assert.equal(affects('PyPI', '1.89.2', a).fixed, '1.89.7');
  assert.equal(affects('PyPI', '1.88.6', a).hit, false);
});

test('listed versions match exactly, and no fix is claimed', () => {
  assert.deepEqual(affects('npm', '2.4.22', { versions: ['2.4.22'] }), { hit: true, fixed: null });
  assert.deepEqual(affects('npm', '2.4.23', { versions: ['2.4.22'] }), { hit: false });
});

test('what cannot be compared is unknown, never clear', () => {
  assert.equal(affects('npm', 'workspace:*', { ranges: [{ from: '0' }] }), null);
  assert.equal(affects('npm', '1.0.0', { ranges: [{ from: '0', fixed: 'abcdef' }] }), null);
});

test('names and stability', () => {
  assert.equal(normal('PyPI', 'Browser_Use'), 'browser-use');
  assert.equal(isStable('PyPI', '1.101.0rc1'), false);
  assert.equal(isStable('PyPI', '1.101.0'), true);
  assert.equal(isStable('npm', '2.0.0-beta.1'), false);
});
