import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, formatDate, kennenFormula, spinnenFormula, cleanEpisodeTitle, hostKey, presenterUnsure, searchHref, parseLand, stripEmphasis, clampWords, cleanQuote, cleanSummary, cleanRole } from './format';

test('formatTime: mm:ss und h:mm:ss', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(1461.9), '24:21');
  assert.equal(formatTime(3672), '1:01:12');
});

test('formatDate: TT.MM.JJJJ in Wiener Zeit', () => {
  assert.equal(formatDate('2021-10-20T16:57:41.000Z'), '20.10.2021');
  assert.equal(formatDate(new Date('2026-02-24T23:30:00Z')), '25.02.2026');
});

test('kennenFormula: Geschlecht aus der Ansage, sonst Grundform', () => {
  assert.equal(kennenFormula('DE', 'deutsche'), 'Diese Deutsche sollten Sie kennen.');
  assert.equal(kennenFormula('DE', 'deutschen'), 'Diesen Deutschen sollten Sie kennen.');
  assert.equal(kennenFormula('AT', 'österreicherin'), 'Diese Österreicherin sollten Sie kennen.');
  assert.equal(kennenFormula('CH', 'schweizer'), 'Diesen Schweizer sollten Sie kennen.');
  assert.equal(kennenFormula('CH', null), 'Diesen Schweizer sollten Sie kennen.');
});

test('spinnenFormula', () => {
  assert.equal(spinnenFormula('AT'), 'Die spinnen, die Österreicher.');
  assert.equal(spinnenFormula('DE'), 'Die spinnen, die Deutschen.');
});

test('cleanEpisodeTitle entfernt Feed-Präfix', () => {
  assert.equal(cleanEpisodeTitle('Alpenpodcast:Days after Kurz'), 'Days after Kurz');
  assert.equal(cleanEpisodeTitle('Politikpodcast:Die Emoji-Regierung'), 'Die Emoji-Regierung');
  assert.equal(cleanEpisodeTitle('Alpenpocast: Tippfehler'), 'Tippfehler');
  assert.equal(cleanEpisodeTitle('Tirol: Ein Land'), 'Tirol: Ein Land');
  assert.equal(cleanEpisodeTitle('Es stinkt am Bodensee'), 'Es stinkt am Bodensee');
});

test('hostKey und presenterUnsure', () => {
  assert.equal(hostKey('Florian Gasser'), 'florian');
  assert.equal(hostKey('Gast'), null);
  assert.equal(hostKey(null), null);
  // Host stellt meist jemanden aus dem eigenen Land vor
  assert.equal(presenterUnsure('kennen', 'DE', 'Florian Gasser'), true);
  assert.equal(presenterUnsure('kennen', 'AT', 'Florian Gasser'), false);
  assert.equal(presenterUnsure('spinnen', 'DE', 'Florian Gasser'), false);
  assert.equal(presenterUnsure('spinnen', 'DE', 'Gast'), true);
});

test('searchHref: Deeplink in die Suche mit ganzen Sekunden', () => {
  assert.equal(searchHref('ep 1', 1461.9), '/?episode=ep%201&t=1461');
});

test('parseLand: Groß-/Kleinschreibung egal, Unbekanntes ignoriert', () => {
  assert.equal(parseLand('ch'), 'CH');
  assert.equal(parseLand('AT'), 'AT');
  assert.equal(parseLand('xx'), undefined);
  assert.equal(parseLand(['de']), 'DE');
  assert.equal(parseLand(undefined), undefined);
});

test('stripEmphasis: Markdown-Hervorhebung entfernen', () => {
  assert.equal(stripEmphasis('Sein Lied *Bad Language* war'), 'Sein Lied Bad Language war');
  assert.equal(stripEmphasis('**fett** und __auch__ und _kursiv_'), 'fett und auch und kursiv');
  assert.equal(stripEmphasis('*Romeo und Julia* oder *Hamlet*'), 'Romeo und Julia oder Hamlet');
  // Wortinterne Unterstriche und einzelne Sternchen bleiben
  assert.equal(stripEmphasis('snake_case_name und 5 * 3'), 'snake_case_name und 5 * 3');
});

test('clampWords: höchstens n Wörter, sonst mit …', () => {
  assert.equal(clampWords('eins zwei drei', 25), 'eins zwei drei');
  const long = Array.from({ length: 30 }, (_, i) => `w${i + 1}`).join(' ');
  const out = clampWords(long, 25);
  assert.equal(out.replace(/ …$/, '').split(/\s+/).length, 25);
  assert.ok(out.endsWith(' …'));
});

test('cleanQuote: Hervorhebung weg, auf 25 Wörter begrenzt', () => {
  const long = '*' + Array.from({ length: 40 }, () => 'wort').join(' ') + '*';
  assert.equal(cleanQuote(long).replace(/ …$/, '').split(/\s+/).length, 25);
  assert.equal(cleanQuote('**kurz**'), 'kurz');
});

test('cleanSummary: Hervorhebung weg, auf 90 Wörter begrenzt', () => {
  const words = Array.from({ length: 120 }, (_, i) => `w${i}`);
  assert.equal(cleanSummary(`**Fett** ${words.join(' ')}`), clampWords(`Fett ${words.join(' ')}`, 90));
  assert.equal(cleanSummary(words.join(' ')).split(' ').length, 91); // 90 Wörter + „…“
  assert.equal(cleanSummary('Kurz und *gut*.'), 'Kurz und gut.');
});

test('cleanRole: Hervorhebung weg, auf 45 Wörter begrenzt', () => {
  const words = Array.from({ length: 60 }, (_, i) => `w${i}`);
  assert.equal(cleanRole(words.join(' ')), `${words.slice(0, 45).join(' ')} …`);
  assert.equal(cleanRole('**Ex-Bundesrätin**'), 'Ex-Bundesrätin');
});
