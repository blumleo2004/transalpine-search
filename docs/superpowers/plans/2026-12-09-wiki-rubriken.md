# Wiki mit Rubriken — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Öffentliches Wiki unter `/wiki` mit den Rubriken „Sollten Sie kennen“ und „Die spinnen“, gespeist aus per LLM extrahierten Einträgen.

**Architecture:** Reine Funktionen in `src/lib/wiki/` (Segmenterkennung, Prompt/Parsing, Slugs) werden vom Skript `scripts/extract_wiki.ts` genutzt, das Einträge in zwei neue Tabellen schreibt; ein GitHub-Workflow startet es. Server-Components unter `src/app/wiki/` lesen die Tabellen; die Middleware lässt `/wiki` ohne Passwort durch.

**Tech Stack:** Next.js 14 App Router, TypeScript, `pg`, `openai` (`gpt-4o-mini`, JSON-Modus), Tests mit `node:test` über `npx tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-wiki-rubriken-design.md`

## Global Constraints

- Kein Volltext öffentlich: Seiten zeigen nur `summary` (2–3 Sätze) und `quote` (≤ 25 Wörter).
- Jeder Eintrag trägt `episode_id` + `start_time` (Beleg).
- Fußzeile auf jeder Wiki-Seite: „Inoffizielles Fanprojekt – kein Angebot der ZEIT.“ + Link `https://www.zeit.de/serie/servus-gruezi-hallo`.
- Embedding-Spalte bleibt `vector(256)`; neue Tabellen haben keine Vektoren (Neon 512 MB).
- Keine Secrets im Repo; `.env.local` bleibt ungetrackt.
- Modell: `gpt-4o-mini`, `temperature: 0.1`, `response_format: { type: 'json_object' }` (wie `explain-match`).
- Rubrik-Kennungen: `'kennen'` und `'spinnen'`. Länder: `'CH' | 'AT' | 'DE'`.

## Review Focus

1. Ansage steht nicht allein, sondern in einem längeren Abschnitt, oder mit Transkriptionsvarianten („Diese Österreicher sollten Sie kennen“, Kleinschreibung, „Mattes“) → wird trotzdem erkannt. (Task 1)
2. Dieselbe Rubrik wird in einer Folge mehrfach erwähnt (Vorschau am Anfang, „wie vorhin in …“) → genau ein Eintrag pro Folge und Rubrik, und zwar das Segment mit der kürzesten Ansage. (Task 1)
3. Abschluss „…ihr spinnt.“ ohne Ansage „Die spinnen, die …“ → erzeugt keinen Eintrag. (Task 1)
4. Modell liefert kaputtes JSON oder leere Pflichtfelder → Segment wird übersprungen und geloggt, Lauf läuft weiter. (Task 2)
5. Öffentlicher Zugriff auf `/api/search` o. Ä. über die Wiki-Ausnahme → bleibt gesperrt. (Task 4)

---

### Task 1: Segmenterkennung + Schema

**Files:**
- Create: `src/lib/wiki/segments.ts`
- Create: `src/lib/wiki/segments.test.ts`
- Modify: `db/schema.sql` (neue Tabellen anhängen)
- Modify: `package.json` (Script `"test": "tsx --test src/**/*.test.ts"`)

**Interfaces:**
- Produces:
  ```ts
  export type Rubric = 'kennen' | 'spinnen';
  export type Land = 'CH' | 'AT' | 'DE';
  export interface ChunkRow { episode_id: string; start_time: number; end_time: number; speaker: string; content: string }
  export interface Segment { episode_id: string; rubric: Rubric; land: Land; start_time: number; announcer: string; text: string }
  export function detectRubric(content: string): { rubric: Rubric; land: Land } | null;
  export function buildSegments(chunks: ChunkRow[]): Segment[]; // chunks einer Folge, nach start_time sortiert
  ```

- [ ] **Step 1: Tests schreiben** (`segments.test.ts`)
  - `detectRubric('Diesen Schweizer sollten Sie kennen.')` → `{rubric:'kennen', land:'CH'}`
  - `detectRubric('Diese Österreicherin sollten sie kennen. Man kennen.')` → `{kennen, AT}`
  - `detectRubric('Diese Österreicher sollten Sie kennen')` → `{kennen, AT}`
  - `detectRubric('Diesen Deutschen sollten Sie kennen')` und `'Diese Deutsche sollten Sie kennen'` → `{kennen, DE}`
  - `detectRubric('Die spinnen, die Schweizer.')` → `{spinnen, CH}`; `'die spinnen die deutschen'` → `{spinnen, DE}`
  - `detectRubric('Also liebe Freunde, ihr spinnt.')` → `null`
  - `detectRubric('… und dann kommt gleich noch: Diesen Schweizer sollten Sie kennen. Er heißt …')` → `{kennen, CH}` (Ansage mitten im Abschnitt)
  - `buildSegments`: Folge mit Ansage bei 600 s, Folgeabschnitte bis 1200 s → ein Segment, `start_time 600`, Text enthält nur Abschnitte mit `start_time < 600 + 300`, endet vor der nächsten Rubrik-Ansage.
  - `buildSegments`: dieselbe Rubrik zweimal (60 s in langem Abschnitt, 900 s als kurzer Abschnitt) → genau ein Segment mit `start_time 900`.
  - `buildSegments`: Ansager = `speaker` des Ansage-Abschnitts.

- [ ] **Step 2:** `npm test` → FAIL (Modul fehlt)

- [ ] **Step 3: Implementieren.** Regex, case-insensitive, über Umlaute:
  `diese[nr]?\s+(schweizer(in)?|österreicher(in)?|deutschen?|deutsche[r]?)\s+sollten\s+sie\s+kennen` und
  `die\s+spinnen,?\s+die\s+(schweizer|österreicher|deutschen)`. Fenster: 300 s ab Ansage oder bis zur nächsten Ansage (welche zuerst). Auswahl bei mehreren Treffern gleicher Rubrik: kürzester Ansage-Abschnitt (Wortzahl), bei Gleichstand der spätere.

- [ ] **Step 4:** Tabellen in `db/schema.sql` anhängen:
  ```sql
  CREATE TABLE IF NOT EXISTS wiki_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    rubric text NOT NULL,              -- 'kennen' | 'spinnen'
    episode_id text NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
    start_time double precision NOT NULL,
    land text NOT NULL,                -- 'CH' | 'AT' | 'DE'
    title text NOT NULL,               -- Name der Person bzw. Ziel der Tirade
    person_slug text REFERENCES wiki_people(slug),
    presenter text,
    summary text NOT NULL,
    quote text,
    raw jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (episode_id, rubric)
  );
  CREATE TABLE IF NOT EXISTS wiki_people (slug text PRIMARY KEY, name text NOT NULL, land text NOT NULL, role text);
  ```
  (`wiki_people` vor `wiki_entries` anlegen.) Gegen Neon ausführen: nur diese zwei `CREATE`-Statements.

- [ ] **Step 5:** `npm test` → PASS; `\d wiki_entries` per Abfrage prüfen.

- [ ] **Step 6: Commit** `feat(wiki): rubric segment detection and wiki tables`

### Task 2: Extraktion

**Files:**
- Create: `src/lib/wiki/extract.ts`, `src/lib/wiki/extract.test.ts`
- Create: `scripts/extract_wiki.ts`

**Interfaces:**
- Consumes: `Segment`, `buildSegments`, `ChunkRow` aus Task 1.
- Produces:
  ```ts
  export interface Extracted { title: string; role: string | null; presenter: string | null; summary: string; quote: string | null }
  export function buildPrompt(seg: Segment): string;
  export function parseExtraction(json: string, seg: Segment): Extracted | null; // null = überspringen
  export function slugify(name: string): string;
  ```
  CLI: `npx tsx scripts/extract_wiki.ts [--limit N] [--force] [--dry-run] [--episode <id>]`

- [ ] **Step 1: Tests**
  - `slugify('Hannes Androsch')` → `'hannes-androsch'`; `slugify('Jürg Rüegg')` → `'juerg-rueegg'`; `slugify('  Doris  Leuthard ')` → `'doris-leuthard'`.
  - `parseExtraction('{"title":"Doris Leuthard","role":"Ex-Bundesrätin","presenter":"Matthias Daum","summary":"A. B.","quote":"x"}', seg)` → Objekt mit diesen Werten.
  - `parseExtraction('nicht json', seg)` → `null`; fehlendes/leeres `title` oder `summary` → `null`.
  - `quote` mit 40 Wörtern → auf 25 Wörter gekürzt, mit „…“.
  - `buildPrompt(seg)` enthält Rubrik-spezifische Anweisung, das Land, den Segmenttext und den Satz „Ignoriere Werbung.“

- [ ] **Step 2:** `npm test` → FAIL

- [ ] **Step 3: Implementieren.** Prompt auf Deutsch, verlangt JSON mit genau den Feldern von `Extracted`; bei `kennen` ist `title` der Name der vorgestellten Person und `role` ihre Rolle in einem Satz; bei `spinnen` ist `title` das Ziel („die Zürcher Verkehrsbetriebe“) und `role` der Anlass. Sprecherlabels im Segment mitgeben (`[Matthias Daum]: …`).

- [ ] **Step 4: Skript.** Lädt Chunks folgenweise (`ORDER BY episode_id, start_time`), `buildSegments`, überspringt vorhandene `(episode_id, rubric)` außer bei `--force`, ruft OpenAI (3 parallel), bei `kennen` Upsert in `wiki_people` (`ON CONFLICT (slug) DO NOTHING`), dann `INSERT … ON CONFLICT (episode_id, rubric) DO UPDATE`. `--dry-run` schreibt nichts, druckt JSON. Am Ende: Zähler „neu / übersprungen / fehlgeschlagen“.

- [ ] **Step 5: Prüfen** (braucht `OPENAI_API_KEY`, sonst nur über Task 3): `--dry-run --limit 5` → 5 plausible Einträge.

- [ ] **Step 6: Commit** `feat(wiki): LLM extraction of rubric entries`

### Task 3: Workflow

**Files:**
- Create: `.github/workflows/wiki-extract.yml`
- Modify: `.github/workflows/<ingest>.yml` (zweiter Schritt nach der Aufnahme)

- [ ] **Step 1:** `wiki-extract.yml`: `workflow_dispatch` mit Inputs `limit` (leer = alle), `dry_run` (bool, Standard `true`), `force` (bool, Standard `false`); Env `DATABASE_URL`, `OPENAI_API_KEY` aus Secrets; Node 20, `npm ci`.
- [ ] **Step 2:** Im Aufnahme-Workflow nach „Run Ingestion Script“ den Schritt `npx tsx scripts/extract_wiki.ts` ergänzen (nur neue Einträge).
- [ ] **Step 3:** Push, dann `gh workflow run wiki-extract.yml -f limit=10 -f dry_run=true` → Log zeigt 10 plausible Einträge. Danach `dry_run=false` ohne Limit → Zähler im Log, Abfrage `SELECT rubric, land, count(*) FROM wiki_entries GROUP BY 1,2`.
- [ ] **Step 4: Commit** `ci(wiki): extraction workflow`

### Task 4: Öffentliche Wiki-Seiten

**Files:**
- Create: `src/lib/publicPaths.ts`, `src/lib/publicPaths.test.ts`
- Modify: `src/middleware.ts` (nutzt `isPublicPath`)
- Create: `src/lib/wiki/data.ts`
- Create: `src/app/wiki/layout.tsx`, `src/app/wiki/wiki.module.css`
- Create: `src/app/wiki/page.tsx`, `src/app/wiki/sollten-sie-kennen/page.tsx`, `src/app/wiki/die-spinnen/page.tsx`, `src/app/wiki/person/[slug]/page.tsx`, `src/app/wiki/folge/[id]/page.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function isPublicPath(pathname: string): boolean; // bisherige Ausnahmen + '/wiki' und '/wiki/…'
  // data.ts
  export interface WikiEntry { id: string; rubric: Rubric; land: Land; title: string; person_slug: string | null; presenter: string | null; summary: string; quote: string | null; episode_id: string; episode_title: string; pub_date: string; start_time: number }
  export function listEntries(rubric: Rubric, land?: Land): Promise<WikiEntry[]>;
  export function getPerson(slug: string): Promise<{ person: { slug: string; name: string; land: Land; role: string | null }; entries: WikiEntry[]; mentions: { episode_id: string; episode_title: string; start_time: number; snippet: string }[] } | null>;
  export function getEpisode(id: string): Promise<{ id: string; title: string; pub_date: string; description: string; entries: WikiEntry[]; speakerShare: { speaker: string; seconds: number }[] } | null>;
  export function getOverview(): Promise<{ counts: Record<Rubric, number>; latest: WikiEntry[] }>;
  ```

- [ ] **Step 1: Tests** für `isPublicPath`: `'/wiki'`, `'/wiki/person/x'`, `'/login'`, `'/api/keepalive'` → true; `'/wikipedia'`, `'/api/search'`, `'/'`, `'/api/wiki'` → false.
- [ ] **Step 2:** `npm test` → FAIL; implementieren; Middleware umstellen; `npm test` → PASS.
- [ ] **Step 3: `data.ts`** mit parametrisierten Abfragen. `mentions`: `content ILIKE '%' || name || '%'`, max. 30, `snippet` = 160 Zeichen um den Treffer (Trigram-Index trägt das).
- [ ] **Step 4: Seiten.** Server Components, `export const revalidate = 86400`. Liste: Filterlinks nach Land (`?land=CH`), Karten mit Titel, Rolle, Land-Flagge (`src/components/CountryFlag.tsx`), Kurzfassung, Zitat, Folge + Minute (`mm:ss`), Link „In der Suche öffnen“ → `/?episode=<id>&t=<start_time>`. Person/Folge: `notFound()` bei `null`. Styles mit den Tokens aus `globals.css` (`--surface`, `--accent-gold`, `--font-serif` für Überschriften). Fußzeile laut Global Constraints im `layout.tsx`. `generateMetadata` mit Titel je Seite.
- [ ] **Step 5: Prüfen:** `npm run build` ohne Fehler; `npm run dev` mit `.env.local`, alle fünf Routen öffnen (HTTP 200, Inhalte sichtbar); `/wiki/person/gibts-nicht` → 404. Mit gesetztem `APP_PASSWORD` ohne Cookie: `/wiki` → 200, `/api/search?q=x` → 401.
- [ ] **Step 6: Commit + Push** `feat(wiki): public wiki pages` → Vercel-Deploy, Live-URL `/wiki` prüfen.

### Task 5: Doku

- [ ] `CLAUDE.md`: Abschnitt „Wiki“ (Tabellen, Skript, Workflow, öffentliche Routen), Feed-Wechsel auf öffentlichen Simplecast-Feed + Titel-Abgleich, Episodenzahl aktualisieren. README: Wiki-Zeile. Commit `docs: wiki and feed switch`.
