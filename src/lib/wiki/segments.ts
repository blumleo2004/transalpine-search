export type Rubric = 'kennen' | 'spinnen';
export type Land = 'CH' | 'AT' | 'DE';

export interface ChunkRow {
  episode_id: string;
  start_time: number;
  end_time: number;
  speaker: string;
  content: string;
}

export interface Segment {
  episode_id: string;
  rubric: Rubric;
  land: Land;
  start_time: number;
  announcer: string;
  text: string;
  lines: { speaker: string; content: string }[];
}

const WINDOW_SECONDS = 300;

const KENNEN_RE = /diese[nr]?\s+(schweizer(?:in)?|österreicher(?:in)?|deutsche[nr]?)\s+sollten\s+sie\s+kennen/i;
const SPINNEN_RE = /die\s+spinnen,?\s+die\s+(schweizer|österreicher|deutschen)/i;

function landOf(word: string): Land {
  const w = word.toLowerCase();
  if (w.startsWith('schweizer')) return 'CH';
  if (w.startsWith('österreicher')) return 'AT';
  return 'DE';
}

export function detectRubric(content: string): { rubric: Rubric; land: Land } | null {
  const k = KENNEN_RE.exec(content);
  if (k) return { rubric: 'kennen', land: landOf(k[1]) };
  const s = SPINNEN_RE.exec(content);
  if (s) return { rubric: 'spinnen', land: landOf(s[1]) };
  return null;
}

function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

export function buildSegments(chunks: ChunkRow[]): Segment[] {
  const hits = chunks.flatMap((chunk, index) => {
    const d = detectRubric(chunk.content);
    return d ? [{ chunk, index, ...d }] : [];
  });

  // Pro Rubrik: kürzester Ansage-Abschnitt, bei Gleichstand der spätere.
  const best = new Map<Rubric, (typeof hits)[number]>();
  for (const h of hits) {
    const cur = best.get(h.rubric);
    if (!cur || wordCount(h.chunk.content) <= wordCount(cur.chunk.content)) best.set(h.rubric, h);
  }

  const segments: Segment[] = [];
  for (const h of Array.from(best.values())) {
    const next = hits.find((o) => o.index > h.index);
    const limit = Math.min(
      h.chunk.start_time + WINDOW_SECONDS,
      next ? next.chunk.start_time : Infinity,
    );
    const used = chunks.slice(h.index).filter((c, i) => i === 0 || c.start_time < limit);
    const text = used.map((c) => c.content).join(' ');
    segments.push({
      episode_id: h.chunk.episode_id,
      rubric: h.rubric,
      land: h.land,
      start_time: h.chunk.start_time,
      announcer: h.chunk.speaker,
      text,
      lines: used.map((c) => ({ speaker: c.speaker, content: c.content })),
    });
  }
  return segments.sort((a, b) => a.start_time - b.start_time);
}
