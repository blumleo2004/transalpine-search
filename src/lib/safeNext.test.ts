import test from 'node:test';
import assert from 'node:assert/strict';
import { safeNext } from './safeNext';

test('safeNext: gleiche Origin, relativer Pfad bleibt', () => {
  assert.equal(safeNext('/'), '/');
  assert.equal(safeNext('/?episode=x&t=5'), '/?episode=x&t=5');
  assert.equal(safeNext('/wiki/person/a-b'), '/wiki/person/a-b');
  assert.equal(safeNext(['/stats', '/x']), '/stats');
});

test('safeNext: fehlend oder leer → /', () => {
  assert.equal(safeNext(undefined), '/');
  assert.equal(safeNext(null), '/');
  assert.equal(safeNext(''), '/');
  assert.equal(safeNext([]), '/');
});

test('safeNext: bösartige Ziele → /', () => {
  for (const bad of [
    '//evil.com',
    '//evil.com/path',
    '/\\evil.com',
    '/\\/evil.com',
    '\\\\evil.com',
    'https://evil.com',
    'http:/evil.com',
    'javascript:alert(1)',
    'evil.com',
    'wiki',
    ' /wiki',
    '/\t/evil.com',
    '/\n/evil.com',
    '/%0a/evil.com'.replace('%0a', '\n'),
    '/login',
    '/login?next=/x',
  ]) {
    assert.equal(safeNext(bad), '/', JSON.stringify(bad));
  }
});

test('safeNext: Pfad-Normalisierung erzeugt kein protokoll-relatives Ziel', () => {
  for (const bad of [
    '/.//evil.com',
    '/a/..//evil.com',
    '/%2e//evil.com',
    '/%2e%2e//evil.com',
    '/./\\evil.com',
  ]) {
    const out = safeNext(bad);
    assert.ok(!out.startsWith('//') && !out.includes('\\'), `${JSON.stringify(bad)} → ${out}`);
    assert.equal(out, '/', JSON.stringify(bad));
  }
});
