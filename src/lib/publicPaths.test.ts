import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicPath } from './publicPaths';

test('isPublicPath: öffentliche Pfade', () => {
  for (const p of ['/wiki', '/wiki/', '/wiki/person/x', '/wiki/folge/abc', '/login', '/api/login', '/api/keepalive', '/icon.svg', '/_next/static/x.js', '/robots.txt']) {
    assert.equal(isPublicPath(p), true, p);
  }
});

test('isPublicPath: geschützte Pfade', () => {
  for (const p of ['/wikipedia', '/api/search', '/', '/api/wiki', '/api/wiki/x', '/wiki-x', '/api/keepalive/x', '/loginx', '/robots.txt/x']) {
    assert.equal(isPublicPath(p), false, p);
  }
});
