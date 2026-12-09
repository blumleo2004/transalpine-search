import type { Land, Rubric } from './segments';

export const LANDS: Land[] = ['CH', 'AT', 'DE'];
export const LAND_NAME: Record<Land, string> = { CH: 'Schweiz', AT: 'Österreich', DE: 'Deutschland' };
/** „aus der Schweiz“, „aus Österreich“ */
export const LAND_DAT: Record<Land, string> = { CH: 'der Schweiz', AT: 'Österreich', DE: 'Deutschland' };

export const HOSTS = [
  { key: 'matthias', name: 'Matthias Daum', slug: 'matthias-daum', land: 'CH' as Land, city: 'Zürich' },
  { key: 'florian', name: 'Florian Gasser', slug: 'florian-gasser', land: 'AT' as Land, city: 'Wien' },
  { key: 'lenz', name: 'Lenz Jacobsen', slug: 'lenz-jacobsen', land: 'DE' as Land, city: 'Berlin' },
] as const;
export type HostKey = (typeof HOSTS)[number]['key'];

/** Sekunden → m:ss bzw. h:mm:ss */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function formatDate(d: string | Date): string {
  return new Intl.DateTimeFormat('de-AT', {
    timeZone: 'Europe/Vienna',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(d));
}

const KENNEN_FORMS: Record<Land, [string, string]> = {
  CH: ['Diesen Schweizer', 'Diese Schweizerin'],
  AT: ['Diesen Österreicher', 'Diese Österreicherin'],
  DE: ['Diesen Deutschen', 'Diese Deutsche'],
};
const SPINNEN_FORMS: Record<Land, string> = { CH: 'Schweizer', AT: 'Österreicher', DE: 'Deutschen' };

/**
 * Ansage der Rubrik. `word` ist das Landeswort aus der gesprochenen Ansage
 * („österreicherin“, „deutsche“ …); daraus kommt nur das Geschlecht, der Text selbst
 * stammt aus der Tabelle. Ohne Ansage: Grundform.
 */
export function kennenFormula(land: Land, word: string | null): string {
  const w = (word ?? '').toLowerCase();
  const feminine = w.endsWith('in') || w === 'deutsche';
  return `${KENNEN_FORMS[land][feminine ? 1 : 0]} sollten Sie kennen.`;
}

export function spinnenFormula(land: Land): string {
  return `Die spinnen, die ${SPINNEN_FORMS[land]}.`;
}

export function cleanEpisodeTitle(title: string): string {
  // Feed-Präfixe älterer Folgen („Alpenpodcast:“, „Alpenpocast:“, „Politikpodcast:“)
  return title.replace(/^(?:Alpenpod?cast|Politikpodcast):\s*/i, '');
}

export function hostKey(name: string | null | undefined): HostKey | null {
  return HOSTS.find((h) => h.name === name)?.key ?? null;
}

/**
 * Sprecher-Labels sind automatisch erkannt und teils falsch. Als unsicher gilt:
 * kein bekannter Host, oder bei „Sollten Sie kennen“ ein Host aus einem anderen Land
 * (die Hosts stellen fast immer jemanden aus dem eigenen Land vor).
 */
export function presenterUnsure(rubric: Rubric, land: Land, presenter: string | null): boolean {
  const host = HOSTS.find((h) => h.name === presenter);
  if (!host) return true;
  return rubric === 'kennen' && host.land !== land;
}

export function searchHref(episodeId: string, startTime: number): string {
  return `/?episode=${encodeURIComponent(episodeId)}&t=${Math.floor(startTime)}`;
}

export function parseLand(v: string | string[] | undefined): Land | undefined {
  const s = (Array.isArray(v) ? v[0] : v)?.toUpperCase();
  return LANDS.find((l) => l === s);
}

export const MAX_QUOTE_WORDS = 25;
export const MAX_SUMMARY_WORDS = 90;
export const MAX_ROLE_WORDS = 45;

/** Markdown-Hervorhebung (`**x**`, `__x__`, `*x*`, `_x_`) aus LLM-Texten entfernen. */
export function stripEmphasis(text: string): string {
  return text
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(^|[^\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/g, '$1$2')
    .replace(/(^|[^\w])_(?=\S)([^_]+?)(?<=\S)_(?!\w)/g, '$1$2');
}

/** Auf höchstens `max` Wörter kürzen, Kürzung mit „…“ markieren. */
export function clampWords(text: string, max: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length <= max ? words.join(' ') : `${words.slice(0, max).join(' ')} …`;
}

/** Zitat für die Ausgabe: ohne Hervorhebung, höchstens 25 Wörter (Global Constraint). */
export function cleanQuote(quote: string): string {
  return clampWords(stripEmphasis(quote), MAX_QUOTE_WORDS);
}

/** Zusammenfassung für die Ausgabe: ohne Hervorhebung, höchstens 90 Wörter. */
export function cleanSummary(summary: string): string {
  return clampWords(stripEmphasis(summary), MAX_SUMMARY_WORDS);
}

/** Rolle/Anlass für die Ausgabe: ohne Hervorhebung, höchstens 45 Wörter. */
export function cleanRole(role: string): string {
  return clampWords(stripEmphasis(role), MAX_ROLE_WORDS);
}
