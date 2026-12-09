import { query, getPool } from '../src/lib/db';
import { OpenAI } from 'openai';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { buildSegments, type ChunkRow, type Segment } from '../src/lib/wiki/segments';
import { buildPrompt, parseExtraction, slugify, type Extracted } from '../src/lib/wiki/extract';
import { pickProvider } from '../src/lib/wiki/llm';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const FORCE = flag('force');
const DRY = flag('dry-run');
// Dry-Run ohne --limit: nur 10 Segmente, damit ein Probelauf nicht das ganze Archiv durch das LLM schickt.
const DRY_DEFAULT_LIMIT = 10;
const LIMIT = opt('limit') ? parseInt(opt('limit')!, 10) : DRY ? DRY_DEFAULT_LIMIT : Infinity;
const EPISODE = opt('episode');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const provider = pickProvider(process.env);
  if (!provider) throw new Error('Kein LLM-Schlüssel (OPENAI_API_KEY, GEMINI_API_KEY oder MISTRAL_API_KEY) gesetzt');
  const client = new OpenAI({
    apiKey: provider.apiKey,
    baseURL: provider.baseURL,
    // Natives fetch: node-fetch in openai@4 bricht Gemini-Antworten mit "Premature close" ab.
    fetch: globalThis.fetch as any,
  });
  const concurrency = provider.name === 'gemini' ? 1 : 3;
  console.error(`LLM: ${provider.name} / ${provider.model}, Parallelität ${concurrency}${DRY ? ', dry-run' : ''}`);
  if (DRY && !opt('limit')) console.error(`dry-run ohne --limit: Standardlimit ${DRY_DEFAULT_LIMIT} Segmente`);

  async function callLLM(prompt: string): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await client.chat.completions.create({
          model: provider!.model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        });
        // Manche Anbieter (Mistral) liefern content als Array von Teilen.
        const content: unknown = res.choices[0]?.message?.content;
        if (Array.isArray(content)) {
          return content.map((p: any) => (typeof p === 'string' ? p : p?.text ?? '')).join('');
        }
        return typeof content === 'string' ? content : '';
      } catch (e: any) {
        const retryable = e?.status === 429 || e?.status === 503;
        if (!retryable || attempt >= 5) throw e;
        const wait = 5000 * 2 ** attempt;
        console.error(`  HTTP ${e.status}, neuer Versuch in ${wait / 1000}s`);
        await sleep(wait);
      }
    }
  }

  // Vorfilter in SQL: nur Folgen, in denen ein Chunk eine Ansage enthalten kann (Obermenge von
  // KENNEN_RE/SPINNEN_RE in segments.ts, die ebenfalls pro Chunk prüfen). Erst für diese Folgen
  // werden alle Chunks geladen, statt das ganze Transkript-Archiv zu übertragen.
  const candidates = (
    await query<{ episode_id: string }>(
      `SELECT DISTINCT episode_id
         FROM transcript_chunks
        WHERE content ~* '(sollten\\s+sie\\s+kennen|die\\s+spinnen)'
          ${EPISODE ? 'AND episode_id = $1' : ''}`,
      EPISODE ? [EPISODE] : [],
    )
  ).map((r) => r.episode_id);
  console.error(`${candidates.length} Folgen mit möglicher Ansage`);

  const rows = candidates.length
    ? await query<ChunkRow>(
        `SELECT episode_id, start_time::float8 AS start_time, end_time::float8 AS end_time, speaker, content
           FROM transcript_chunks
          WHERE episode_id = ANY($1::text[])
          ORDER BY episode_id, start_time`,
        [candidates],
      )
    : [];
  const byEpisode = new Map<string, ChunkRow[]>();
  for (const r of rows) {
    const a = byEpisode.get(r.episode_id) ?? [];
    a.push(r);
    byEpisode.set(r.episode_id, a);
  }
  let segments: Segment[] = Array.from(byEpisode.values()).flatMap((c) => buildSegments(c));

  const existing = new Set(
    (await query<{ k: string }>(`SELECT episode_id::text || ':' || rubric AS k FROM wiki_entries`)).map((r) => r.k),
  );
  let skipped = 0;
  if (!FORCE && !DRY) {
    const before = segments.length;
    segments = segments.filter((s) => !existing.has(`${s.episode_id}:${s.rubric}`));
    skipped = before - segments.length;
  }
  segments = segments.slice(0, LIMIT);
  console.error(`${segments.length} Segmente zu verarbeiten`);

  let created = 0;
  let failed = 0;
  let next = 0;

  async function handle(seg: Segment) {
    const tag = `${seg.episode_id} ${seg.rubric} @${Math.round(seg.start_time)}s`;
    try {
      const raw = await callLLM(buildPrompt(seg));
      const ex: Extracted | null = parseExtraction(raw, seg);
      if (!ex) {
        console.error(`übersprungen (kein gültiges Ergebnis): ${tag}\n  ${raw.slice(0, 200)}`);
        failed++;
        return;
      }
      if (DRY) {
        console.log(JSON.stringify({ episode_id: seg.episode_id, rubric: seg.rubric, land: seg.land, start_time: seg.start_time, ...ex }, null, 2));
        created++;
        return;
      }
      let slug: string | null = null;
      if (seg.rubric === 'kennen') {
        slug = slugify(ex.title);
        await query(
          `INSERT INTO wiki_people (slug, name, land, role) VALUES ($1,$2,$3,$4)
           ON CONFLICT (slug) DO UPDATE SET role = COALESCE(EXCLUDED.role, wiki_people.role), name = EXCLUDED.name`,
          [slug, ex.title, seg.land, ex.role],
        );
      }
      await query(
        `INSERT INTO wiki_entries (rubric, episode_id, start_time, land, title, role, person_slug, presenter, summary, quote, raw)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (episode_id, rubric) DO UPDATE SET
           start_time=EXCLUDED.start_time, land=EXCLUDED.land, title=EXCLUDED.title, role=EXCLUDED.role,
           person_slug=EXCLUDED.person_slug, presenter=EXCLUDED.presenter, summary=EXCLUDED.summary,
           quote=EXCLUDED.quote, raw=EXCLUDED.raw`,
        [seg.rubric, seg.episode_id, seg.start_time, seg.land, ex.title, ex.role, slug, ex.presenter, ex.summary, ex.quote, JSON.stringify({ model: provider!.model, output: raw })],
      );
      created++;
      console.error(`ok: ${tag} -> ${ex.title}`);
    } catch (e: any) {
      failed++;
      console.error(`fehlgeschlagen: ${tag}: ${e?.message ?? e}`);
    }
  }

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < segments.length) await handle(segments[next++]);
    }),
  );

  console.error(`neu: ${created}, übersprungen: ${skipped}, fehlgeschlagen: ${failed}`);
  await getPool()?.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
