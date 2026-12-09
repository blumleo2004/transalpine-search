import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parseExtraction, slugify } from './extract';
import type { Segment } from './segments';

const seg = (over: Partial<Segment> = {}): Segment => ({
  episode_id: 'e1',
  rubric: 'kennen',
  land: 'CH',
  start_time: 10,
  announcer: 'Lenz Jacobsen',
  text: 'Diesen Schweizer sollten Sie kennen. Doris Leuthard.',
  lines: [
    { speaker: 'Lenz Jacobsen', content: 'Diesen Schweizer sollten Sie kennen.' },
    { speaker: 'Matthias Daum', content: 'Doris Leuthard.' },
  ],
  ...over,
});

test('slugify', () => {
  assert.equal(slugify('Hannes Androsch'), 'hannes-androsch');
  assert.equal(slugify('Jürg Rüegg'), 'juerg-rueegg');
  assert.equal(slugify('  Doris  Leuthard '), 'doris-leuthard');
});

test('parseExtraction: gültig', () => {
  const r = parseExtraction(
    '{"title":"Doris Leuthard","role":"Ex-Bundesrätin","presenter":"Matthias Daum","summary":"A. B.","quote":"x"}',
    seg(),
  );
  assert.deepEqual(r, { title: 'Doris Leuthard', role: 'Ex-Bundesrätin', presenter: 'Matthias Daum', summary: 'A. B.', quote: 'x' });
});

test('parseExtraction: kaputt oder leer -> null', () => {
  assert.equal(parseExtraction('nicht json', seg()), null);
  assert.equal(parseExtraction('{"title":"","summary":"A."}', seg()), null);
  assert.equal(parseExtraction('{"title":"X","summary":"  "}', seg()), null);
  assert.equal(parseExtraction('{"summary":"A."}', seg()), null);
  assert.equal(parseExtraction('[1]', seg()), null);
});

test('parseExtraction: optionale Felder werden null', () => {
  const r = parseExtraction('{"title":"X","summary":"A."}', seg());
  assert.deepEqual(r, { title: 'X', role: null, presenter: null, summary: 'A.', quote: null });
});

test('parseExtraction: Zitat auf 25 Wörter gekürzt', () => {
  const quote = Array.from({ length: 40 }, (_, i) => `w${i}`).join(' ');
  const r = parseExtraction(JSON.stringify({ title: 'X', summary: 'A.', quote }), seg());
  assert.equal(r!.quote, Array.from({ length: 25 }, (_, i) => `w${i}`).join(' ') + '…');
});

test('parseExtraction: kennen mit leerem Slug -> null, spinnen nicht', () => {
  const j = '{"title":"李明","summary":"A."}';
  assert.equal(parseExtraction(j, seg()), null);
  assert.notEqual(parseExtraction(j, seg({ rubric: 'spinnen' })), null);
});

test('buildPrompt kennen', () => {
  const p = buildPrompt(seg());
  assert.match(p, /Person aus der Schweiz vor/);
  assert.match(p, /Transkript:\n[\s\S]*Doris Leuthard\./);
  assert.match(p, /\[Matthias Daum\]: Doris Leuthard\./);
  assert.match(p, /Outro/);
  assert.match(p, /Ignoriere Werbung\./);
  assert.match(p, /vorgestellte Person/);
  assert.match(p, /Rubrik „Diesen\/Diese Schweizer sollten Sie kennen“/);
  assert.match(p, /Wird keine Person vorgestellt, sondern ein Thema, ein kurzer Name dieses Themas/);
  assert.match(p, /Der Einbürgerungstest im Kanton Schwyz/);
});

test('buildPrompt spinnen', () => {
  const p = buildPrompt(seg({ rubric: 'spinnen', land: 'AT', lines: [{ speaker: 'Lenz Jacobsen', content: 'Die ÖBB sind unpünktlich.' }] }));
  assert.match(p, /Rubrik „Die spinnen, die Österreicher“/);
  assert.match(p, /etwas in Österreich/);
  assert.match(p, /Anlass/);
  assert.match(p, /Outro/);
  assert.match(p, /\[Lenz Jacobsen\]: Die ÖBB sind unpünktlich\./);
  assert.match(p, /Ignoriere Werbung\./);
  assert.doesNotMatch(p, /vorgestellte Person/);
});

test('parseExtraction: summary über 900 Zeichen -> null', () => {
  const long = 'a'.repeat(901);
  assert.equal(parseExtraction(JSON.stringify({ title: 'X', summary: long }), seg()), null);
  const ok = 'a'.repeat(900);
  assert.equal(parseExtraction(JSON.stringify({ title: 'X', summary: ok }), seg())!.summary, ok);
});

test('parseExtraction: role auf höchstens 300 Zeichen gekürzt', () => {
  const role = Array.from({ length: 100 }, (_, i) => `wort${i}`).join(' ');
  const r = parseExtraction(JSON.stringify({ title: 'X', summary: 'A.', role }), seg())!;
  assert.ok(r.role!.length <= 300, String(r.role!.length));
  assert.ok(r.role!.endsWith('…'));
  assert.ok(role.startsWith(r.role!.slice(0, -1).trimEnd()));
  const short = 'Ex-Bundesrätin';
  assert.equal(parseExtraction(JSON.stringify({ title: 'X', summary: 'A.', role: short }), seg())!.role, short);
});
