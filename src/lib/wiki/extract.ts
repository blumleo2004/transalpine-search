import type { Segment } from './segments';

export interface Extracted {
  title: string;
  role: string | null;
  presenter: string | null;
  summary: string;
  quote: string | null;
}

const LAND_NAME = { CH: 'die Schweiz', AT: 'Österreich', DE: 'Deutschland' } as const;
const LAND_NAME_PL = { CH: 'Schweizer', AT: 'Österreicher', DE: 'Deutschen' } as const;
const MAX_QUOTE_WORDS = 25;

export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildPrompt(seg: Segment): string {
  const land = LAND_NAME[seg.land];
  const task =
    seg.rubric === 'kennen'
      ? `Der Abschnitt stammt aus der Rubrik „Diesen/Diese ${LAND_NAME_PL[seg.land]} sollten Sie kennen“. Ein Moderator stellt eine vorgestellte Person aus ${land} vor, die im Ausland oft unbekannt ist.
- "title": vollständiger Name der vorgestellten Person.
- "role": ihre Rolle/Beruf in einem Satz.`
      : `Der Abschnitt stammt aus der Rubrik „Die spinnen, die ${LAND_NAME_PL[seg.land]}“. Ein Moderator – meist aus einem anderen Land, manchmal auch aus ${land} selbst – schimpft humorvoll über etwas in ${land}. Das Land ist durch die Ansage festgelegt (${land}), unabhängig von der Herkunft des Sprechers.
- "title": das Ziel der Kritik, kurz (z. B. „die SBB“, „Vorarlberger Seilbahnbetreiber“).
- "role": der Anlass der Kritik in einem Satz.`;

  const transcript = seg.lines.map((l) => `[${l.speaker}]: ${l.content}`).join('\n');

  return `Du extrahierst Daten aus einem Podcast-Transkript des Podcasts „Servus. Grüezi. Hallo.“ (Moderatoren: Lenz Jacobsen (Deutschland), Matthias Daum (Schweiz), Florian Gasser (Österreich)).

${task}
- "presenter": der Moderator, der vorstellt bzw. schimpft. Die Sprecherlabels stammen aus automatischer Spracherkennung und können falsch sein („Gast“, „Sprecher 1“). Nimm einen der drei Moderatorennamen, wenn der Text es klar nahelegt, sonst das Label.
- "summary": 2–3 Sätze auf Deutsch in eigenen Worten.
- "quote": ein kurzes wörtliches Zitat aus dem Text, höchstens ${MAX_QUOTE_WORDS} Wörter.

Regeln:
- Das Transkript endet nicht sauber: Ignoriere alles nach dem Abschluss der Rubrik, etwa nach dem Outro („Das war's diese Woche …“, „Was steht in der ZEIT …“) und alles, was zu einer anderen Rubrik oder einem anderen Thema gehört. Ignoriere Werbung.
- Die Spracherkennung macht Fehler bei Namen („Gaßser“ = Gasser, „Mattes Daum“ = Matthias Daum). Korrigiere offensichtliche Falschschreibungen bekannter Namen, erfinde aber nie einen Namen.
- Gibt es keine klar erkennbare Person bzw. kein klares Ziel, gib "title": "" zurück.
- Antworte ausschließlich mit einem JSON-Objekt mit genau den Feldern title, role, presenter, summary, quote.

Transkript:
${transcript}`;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function clipQuote(q: string): string {
  const words = q.split(/\s+/).filter(Boolean);
  return words.length > MAX_QUOTE_WORDS ? words.slice(0, MAX_QUOTE_WORDS).join(' ') + '…' : q;
}

export function parseExtraction(json: string, _seg: Segment): Extracted | null {
  let o: any;
  try {
    o = JSON.parse(json);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const title = str(o.title);
  const summary = str(o.summary);
  if (!title || !summary) return null;
  const quote = str(o.quote);
  return {
    title,
    role: str(o.role),
    presenter: str(o.presenter),
    summary,
    quote: quote ? clipQuote(quote) : null,
  };
}
