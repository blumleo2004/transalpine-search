import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRubric, buildSegments, type ChunkRow } from './segments';

test('detectRubric: kennen', () => {
  assert.deepEqual(detectRubric('Diesen Schweizer sollten Sie kennen.'), { rubric: 'kennen', land: 'CH' });
  assert.deepEqual(detectRubric('Diese Österreicherin sollten sie kennen. Man kennen.'), { rubric: 'kennen', land: 'AT' });
  assert.deepEqual(detectRubric('Diese Österreicher sollten Sie kennen'), { rubric: 'kennen', land: 'AT' });
  assert.deepEqual(detectRubric('Diesen Deutschen sollten Sie kennen'), { rubric: 'kennen', land: 'DE' });
  assert.deepEqual(detectRubric('Diese Deutsche sollten Sie kennen'), { rubric: 'kennen', land: 'DE' });
});

test('detectRubric: spinnen', () => {
  assert.deepEqual(detectRubric('Die spinnen, die Schweizer.'), { rubric: 'spinnen', land: 'CH' });
  assert.deepEqual(detectRubric('die spinnen die deutschen'), { rubric: 'spinnen', land: 'DE' });
  assert.deepEqual(detectRubric('die spinnen die österreicher'), { rubric: 'spinnen', land: 'AT' });
});

test('detectRubric: keine Rubrik', () => {
  assert.equal(detectRubric('Also liebe Freunde, ihr spinnt.'), null);
});

test('detectRubric: Ansage mitten im Abschnitt', () => {
  assert.deepEqual(
    detectRubric('… und dann kommt gleich noch: Diesen Schweizer sollten Sie kennen. Er heißt …'),
    { rubric: 'kennen', land: 'CH' },
  );
});

const c = (start: number, content: string, speaker = 'A', end = start + 30): ChunkRow =>
  ({ episode_id: 'e1', start_time: start, end_time: end, speaker, content });

test('buildSegments: Fenster 300 s und Ende vor nächster Ansage', () => {
  const chunks = [
    c(0, 'Hallo zusammen'),
    c(600, 'Diesen Schweizer sollten Sie kennen. Er heißt Max.', 'Mike'),
    c(700, 'Er ist Bäcker.'),
    c(850, 'Und Tennisspieler.'),
    c(900, 'Zu spät.'),
    c(1200, 'Ende'),
  ];
  const segs = buildSegments(chunks);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].start_time, 600);
  assert.equal(segs[0].rubric, 'kennen');
  assert.equal(segs[0].land, 'CH');
  assert.ok(segs[0].text.includes('Bäcker') && segs[0].text.includes('Tennisspieler'));
  assert.ok(!segs[0].text.includes('Zu spät'));

  const withNext = [
    c(600, 'Diesen Schweizer sollten Sie kennen.'),
    c(700, 'Details.'),
    c(750, 'Die spinnen, die Deutschen.'),
  ];
  const s2 = buildSegments(withNext).find((s) => s.rubric === 'kennen')!;
  assert.ok(s2.text.includes('Details') && !s2.text.includes('spinnen'));
});

test('buildSegments: gleiche Rubrik zweimal, kürzerer Abschnitt gewinnt', () => {
  const long = 'Wir reden viel. '.repeat(40) + 'Diesen Schweizer sollten Sie kennen. Später mehr.';
  const segs = buildSegments([c(60, long), c(900, 'Diesen Schweizer sollten Sie kennen.')]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].start_time, 900);
});

test('buildSegments: Ansager ist Sprecher des Ansage-Abschnitts', () => {
  const segs = buildSegments([c(10, 'Die spinnen, die Österreicher.', 'Speaker 2')]);
  assert.equal(segs[0].announcer, 'Speaker 2');
  assert.equal(segs[0].rubric, 'spinnen');
});

test('buildSegments: lines tragen Sprecherlabels', () => {
  const segs = buildSegments([
    c(0, 'Diesen Schweizer sollten Sie kennen.', 'Lenz Jacobsen'),
    c(30, 'Er heißt Max.', 'Matthias Daum'),
  ]);
  assert.deepEqual(segs[0].lines, [
    { speaker: 'Lenz Jacobsen', content: 'Diesen Schweizer sollten Sie kennen.' },
    { speaker: 'Matthias Daum', content: 'Er heißt Max.' },
  ]);
});
