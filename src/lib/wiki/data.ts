import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { query } from '../db';
import type { Land, Rubric } from './segments';
import { HOSTS, cleanEpisodeTitle, kennenFormula, spinnenFormula } from './format';

export interface WikiEntry {
  id: string;
  rubric: Rubric;
  land: Land;
  title: string;
  role: string | null;
  person_slug: string | null;
  presenter: string | null;
  summary: string;
  quote: string | null;
  episode_id: string;
  episode_title: string;
  pub_date: string;
  start_time: number;
  /** Ansage der Rubrik, z. B. „Diese Österreicherin sollten Sie kennen.“ */
  formula: string;
}

export interface Mention {
  episode_id: string;
  episode_title: string;
  pub_date: string;
  duration: number | null;
  start_time: number;
  snippet: string;
}

// Landeswort aus der gesprochenen Ansage (nur fürs grammatische Geschlecht der Formel).
// Es wird nur dieses eine Wort gelesen, nie Transkripttext ausgegeben.
const ANSAGE_RE = '(?i)diese[nr]?\\s+(schweizer(?:in)?|österreicher(?:in)?|deutsche[nr]?)\\s+sollten';

const ENTRY_SELECT = `
  SELECT e.id, e.rubric, e.land, e.title, e.role, e.person_slug, e.presenter, e.summary, e.quote,
         e.episode_id, ep.title AS episode_title, ep.pub_date, e.start_time,
         a.ansage_word
    FROM wiki_entries e
    JOIN episodes ep ON ep.id = e.episode_id
    -- Ansage-Chunk über den Index (episode_id, start_time). transcript_chunks.start_time ist
    -- numeric, wiki_entries.start_time float8: daher ein enges Intervall statt Gleichheit.
    LEFT JOIN LATERAL (
      SELECT lower(substring(c.content FROM '${ANSAGE_RE}')) AS ansage_word
        FROM transcript_chunks c
       WHERE e.rubric = 'kennen'
         AND c.episode_id = e.episode_id
         AND c.start_time BETWEEN (e.start_time - 0.001)::numeric AND (e.start_time + 0.001)::numeric
       ORDER BY c.start_time
       LIMIT 1
    ) a ON true`;

interface EntryRow extends Omit<WikiEntry, 'formula' | 'pub_date' | 'start_time'> {
  pub_date: Date | string;
  start_time: number | string;
  ansage_word: string | null;
}

function toEntry(r: EntryRow): WikiEntry {
  const { ansage_word, ...rest } = r;
  return {
    ...rest,
    episode_title: cleanEpisodeTitle(r.episode_title),
    pub_date: new Date(r.pub_date).toISOString(),
    start_time: Number(r.start_time),
    formula: r.rubric === 'kennen' ? kennenFormula(r.land, ansage_word) : spinnenFormula(r.land),
  };
}

/** Schutz gegen doppelte Zeilen (z. B. bei späteren Join-Änderungen). */
function uniqueById(entries: WikiEntry[]): WikiEntry[] {
  const seen = new Set<string>();
  return entries.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

export type SortOrder = 'neu' | 'alt' | 'name';

async function loadEntries(
  rubric: Rubric,
  land?: Land,
  opts: { presenter?: string; sort?: SortOrder } = {},
): Promise<WikiEntry[]> {
  const order =
    opts.sort === 'alt' ? 'ep.pub_date ASC, e.start_time ASC'
    : opts.sort === 'name' ? 'e.title ASC'
    : 'ep.pub_date DESC, e.start_time DESC';
  const rows = await query<EntryRow>(
    `${ENTRY_SELECT}
      WHERE e.rubric = $1
        AND ($2::text IS NULL OR e.land = $2)
        AND ($3::text IS NULL OR e.presenter = $3)
      ORDER BY ${order}`,
    [rubric, land ?? null, opts.presenter ?? null],
  );
  const entries = uniqueById(rows.map(toEntry));
  if (opts.sort === 'name') entries.sort((a, b) => a.title.localeCompare(b.title, 'de'));
  return entries;
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => '\\' + m);
}

async function loadPerson(slug: string): Promise<{
  person: { slug: string; name: string; land: Land; role: string | null };
  entries: WikiEntry[];
  mentions: Mention[];
} | null> {
  const people = await query<{ slug: string; name: string; land: Land; role: string | null }>(
    `SELECT slug, name, land, role FROM wiki_people WHERE slug = $1`,
    [slug],
  );
  const person = people[0];
  if (!person) return null;

  const entryRows = await query<EntryRow>(
    `${ENTRY_SELECT} WHERE e.person_slug = $1 ORDER BY ep.pub_date DESC, e.start_time DESC`,
    [slug],
  );
  // Verwaiste Person (keine Einträge mehr, etwa nach einer Neu-Extraktion): keine Seite.
  if (entryRows.length === 0) return null;

  // Stellen im Archiv, an denen der Name fällt. Nur 160 Zeichen um den Treffer, kein Volltext.
  const mentionRows = await query<Omit<Mention, 'snippet' | 'pub_date'> & { pub_date: Date; start_time: string | number; snippet: string; pos: number; len: number }>(
    `SELECT c.episode_id, ep.title AS episode_title, ep.pub_date, ep.duration, c.start_time,
            substr(c.content, greatest(1, strpos(lower(c.content), lower($1)) - 60), 160) AS snippet,
            greatest(1, strpos(lower(c.content), lower($1)) - 60) AS pos,
            length(c.content) AS len
       FROM transcript_chunks c
       JOIN episodes ep ON ep.id = c.episode_id
      WHERE c.content ILIKE '%' || $2 || '%'
      ORDER BY ep.pub_date DESC, c.start_time ASC
      LIMIT 30`,
    [person.name, escapeLike(person.name)],
  );

  return {
    person,
    entries: uniqueById(entryRows.map(toEntry)),
    mentions: mentionRows.map((m) => ({
      episode_id: m.episode_id,
      episode_title: cleanEpisodeTitle(m.episode_title),
      pub_date: new Date(m.pub_date).toISOString(),
      duration: m.duration == null ? null : Number(m.duration),
      start_time: Number(m.start_time),
      snippet: (m.pos > 1 ? '… ' : '') + m.snippet.trim() + (m.pos + 160 <= m.len ? ' …' : ''),
    })),
  };
}

async function loadEpisode(id: string): Promise<{
  id: string;
  title: string;
  pub_date: string;
  description: string;
  duration: number | null;
  entries: WikiEntry[];
  speakerShare: { speaker: string; seconds: number }[];
} | null> {
  const eps = await query<{ id: string; title: string; pub_date: Date; description: string | null; duration: number | null }>(
    `SELECT id, title, pub_date, description, duration FROM episodes WHERE id = $1`,
    [id],
  );
  const ep = eps[0];
  if (!ep) return null;

  const [entryRows, shares] = await Promise.all([
    query<EntryRow>(`${ENTRY_SELECT} WHERE e.episode_id = $1 ORDER BY e.start_time ASC`, [id]),
    query<{ speaker: string; seconds: string | number }>(
      `SELECT speaker, sum(greatest(end_time - start_time, 0)) AS seconds
         FROM transcript_chunks WHERE episode_id = $1
        GROUP BY speaker ORDER BY seconds DESC`,
      [id],
    ),
  ]);

  return {
    id: ep.id,
    title: cleanEpisodeTitle(ep.title),
    pub_date: new Date(ep.pub_date).toISOString(),
    description: ep.description ?? '',
    duration: ep.duration == null ? null : Number(ep.duration),
    entries: uniqueById(entryRows.map(toEntry)),
    speakerShare: shares.map((s) => ({ speaker: s.speaker, seconds: Number(s.seconds) })),
  };
}

async function loadOverview(): Promise<{
  counts: Record<Rubric, number>;
  byLand: Record<Rubric, Record<Land, number>>;
  latest: WikiEntry[];
  hosts: { name: string; kennen: number; spinnen: number }[];
}> {
  const [countRows, latestRows] = await Promise.all([
    query<{ rubric: Rubric; land: Land; presenter: string | null; n: string }>(
      `SELECT rubric, land, presenter, count(*) AS n FROM wiki_entries GROUP BY rubric, land, presenter`,
    ),
    query<EntryRow>(`${ENTRY_SELECT} ORDER BY ep.pub_date DESC, e.start_time DESC LIMIT 12`),
  ]);

  const counts: Record<Rubric, number> = { kennen: 0, spinnen: 0 };
  const byLand: Record<Rubric, Record<Land, number>> = {
    kennen: { CH: 0, AT: 0, DE: 0 },
    spinnen: { CH: 0, AT: 0, DE: 0 },
  };
  const hosts = HOSTS.map((h) => ({ name: h.name, kennen: 0, spinnen: 0 }));
  for (const r of countRows) {
    const n = Number(r.n);
    counts[r.rubric] += n;
    if (byLand[r.rubric][r.land] !== undefined) byLand[r.rubric][r.land] += n;
    const host = hosts.find((h) => h.name === r.presenter);
    if (host) host[r.rubric] += n;
  }

  return { counts, byLand, latest: uniqueById(latestRows.map(toEntry)).slice(0, 8), hosts };
}

/*
 * Cache: Seiten bleiben force-dynamic (R5), die Daten kommen aber aus dem Next-Datencache,
 * damit Crawler die Neon-Compute nicht wach halten. unstable_cache hängt die Argumente
 * (JSON) an den Schlüssel; react `cache` dedupliziert innerhalb eines Requests
 * (generateMetadata + Seite). Invalidierung: revalidateTag('wiki') oder nach 6 h.
 */
const WIKI_CACHE = { revalidate: 21600, tags: ['wiki'] };

export const listEntries = cache(unstable_cache(loadEntries, ['wiki', 'listEntries', 'v1'], WIKI_CACHE));
export const getPerson = cache(unstable_cache(loadPerson, ['wiki', 'getPerson', 'v1'], WIKI_CACHE));
export const getEpisode = cache(unstable_cache(loadEpisode, ['wiki', 'getEpisode', 'v1'], WIKI_CACHE));
export const getOverview = cache(unstable_cache(loadOverview, ['wiki', 'getOverview', 'v1'], WIKI_CACHE));
