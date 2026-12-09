import type { Segment } from './segments';

export interface Extracted {
  title: string;
  role: string | null;
  presenter: string | null;
  summary: string;
  quote: string | null;
}

const LAND_DAT = { CH: 'der Schweiz', AT: 'Österreich', DE: 'Deutschland' } as const;
const LAND_NAME = { CH: 'die Schweiz', AT: 'Österreich', DE: 'Deutschland' } as const;
const LAND_NAME_PL = { CH: 'Schweizer', AT: 'Österreicher', DE: 'Deutschen' } as const;
const MAX_QUOTE_WORDS = 25;
/** Längere Zusammenfassungen sind kein „2–3 Sätze“-Text mehr, sondern Transkript-Nacherzählung. */
const MAX_SUMMARY_CHARS = 900;
const MAX_ROLE_CHARS = 300;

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
  const landDat = LAND_DAT[seg.land];
  const task =
    seg.rubric === 'kennen'
      ? `Der Abschnitt stammt aus der Rubrik „Diesen/Diese ${LAND_NAME_PL[seg.land]} sollten Sie kennen“. Ein Moderator stellt eine vorgestellte Person aus ${landDat} vor, die im Ausland oft unbekannt ist. Manchmal stellt er stattdessen ein Thema vor (Ort, Berg, Institution, Klang, Wort, Brauch o. Ä.).
- "title": vollständiger Name der vorgestellten Person. Wird keine Person vorgestellt, sondern ein Thema, ein kurzer Name dieses Themas, wenn natürlich mit Artikel (z. B. „Der Einbürgerungstest im Kanton Schwyz“).
- "role": ihre Rolle/Beruf bzw. bei einem Thema eine Beschreibung davon, jeweils in einem Satz.`
      : `Der Abschnitt stammt aus der Rubrik „Die spinnen, die ${LAND_NAME_PL[seg.land]}“. Ein Moderator – meist aus einem anderen Land, manchmal auch aus ${landDat} selbst – schimpft humorvoll über etwas in ${landDat}. Das Land ist durch die Ansage festgelegt (${land}), unabhängig von der Herkunft des Sprechers.
- "title": das Ziel der Kritik, kurz (z. B. „die SBB“, „Vorarlberger Seilbahnbetreiber“).
- "role": der Anlass der Kritik in einem Satz.`;

  const transcript = seg.lines.map((l) => `[${l.speaker}]: ${l.content}`).join('\n');

  return `Du extrahierst Daten aus einem Podcast-Transkript des Podcasts „Servus. Grüezi. Hallo.“ (Moderatoren: Lenz Jacobsen (Deutschland), Matthias Daum (Schweiz), Florian Gasser (Österreich)).

${task}
- "presenter": der Moderator, der vorstellt bzw. schimpft. Die Sprecherlabels stammen aus automatischer Spracherkennung und können falsch sein („Gast“, „Sprecher 1“). Nimm einen der drei Moderatorennamen, wenn der Text es klar nahelegt, sonst das Label.
- "summary": 2–3 Sätze auf Deutsch in eigenen Worten.
- "quote": eine wörtliche Aussage aus dem Text (höchstens ${MAX_QUOTE_WORDS} Wörter), die die Person bzw. das Ziel inhaltlich charakterisiert. Niemals die Ansage der Rubrik selbst (z. B. „diese Schweizerin sollte man kennen“) und nie eine reine Moderationsfloskel wie „ihr spinnt“. Gibt es kein gutes Zitat, gib null zurück.

Regeln:
- Das Transkript endet nicht sauber: Ignoriere alles nach dem Abschluss der Rubrik, etwa nach dem Outro („Das war's diese Woche …“, „Was steht in der ZEIT …“) und alles, was zu einer anderen Rubrik oder einem anderen Thema gehört. Ignoriere Werbung.
- Das Transkript ist Spracherkennung mit phonetischen Falschschreibungen („Gaßser“ = Gasser, „Mattes Daum“ = Matthias Daum, „Muchinga Kambodci“ = Mujinga Kambundji, „Karl Merkert“ = Karl Merkatz). Passt die beschriebene Person oder Rolle eindeutig zu einer bekannten Persönlichkeit, verwende deren korrekte, tatsächliche Schreibweise, ebenso für Titel von Werken (z. B. „Ein echter Wiener geht nicht unter“, Rolle Mundl). Bist du unsicher, behalte die Schreibweise aus dem Transkript. Erfinde nie eine Person oder einen Namen.
- Gibt es keine klar erkennbare Person bzw. kein klares Ziel (bei „sollten Sie kennen“: weder Person noch Thema, etwa nur eine Vorschau-Erwähnung ohne Vorstellung), gib "title": "" zurück. Erfinde nie etwas.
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

function clipRole(r: string): string {
  if (r.length <= MAX_ROLE_CHARS) return r;
  const head = r.slice(0, MAX_ROLE_CHARS - 1);
  const cut = head.lastIndexOf(' ');
  return (cut > 0 ? head.slice(0, cut) : head).trimEnd() + '…';
}

export function parseExtraction(json: string, seg: Segment): Extracted | null {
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
  if (summary.length > MAX_SUMMARY_CHARS) return null;
  // Ohne lateinische Buchstaben/Ziffern wäre der Slug leer (PK '').
  if (seg.rubric === 'kennen' && !slugify(title)) return null;
  const quote = str(o.quote);
  const role = str(o.role);
  return {
    title,
    role: role ? clipRole(role) : null,
    presenter: str(o.presenter),
    summary,
    quote: quote ? clipQuote(quote) : null,
  };
}
