# Transalpine Suchmaschine – Projektübersicht für Claude Code

## Was ist das?
Eine semantische Suchmaschine für den Podcast **"Servus. Grüezi. Hallo." (Transalpina)** (Neue Zürcher Zeitung / ZEIT ONLINE).
Nutzer können in Transkripten von über 420 Episoden (421 Stand 09.12.2026) suchen – nach Themen, Aussagen, Personen – und sich witzige, insiderlastige Statistiken zum Archiv ansehen.

## Tech Stack
- **Frontend/Backend**: Next.js 14 (App Router), TypeScript
- **Datenbank**: [Neon](https://neon.tech) (Serverless Postgres + pgvector), zugegriffen via `pg` (kein ORM, rohes SQL)
- **Embeddings**: OpenAI `text-embedding-3-small`, auf **256 Dimensionen** truncated (`dimensions: 256` Parameter) — siehe "Warum Neon + 256 Dim?" unten
- **Deployment**: Vercel
- **Styling**: CSS Modules

## Warum Neon statt Supabase, und warum 256 statt 1536 Dimensionen? (Migrationsgeschichte)
Das Projekt lief ursprünglich auf Supabase Free Tier ("Nano"-Compute). Das führte zu echten, empirisch bestätigten Problemen:
1. Ein vergessener `pg_cron`-Job (`* * * * *`) versuchte minütlich den Vektor-Index neu zu bauen, kam nie fertig und blockierte sich selbst dauerhaft — das war die Hauptursache für DB-Aussetzer/"resource exhausted".
2. Selbst nach Bereinigung: Der Nano-Tier war zu schwach, um überhaupt einen HNSW- oder IVFFlat-Index über rund 95.000 × 1536-dim Vektoren zu bauen (Build blieb nach 20+ Minuten bei "performing k-means" hängen).
3. Ein Compute-Upgrade bei Supabase ist nur möglich, wenn die gesamte Organisation auf den Pro-Plan ($25/Monat Basis) upgegradet wird — kein günstiges "pay-per-hour"-Upgrade auf Free-Plan-Ebene.

Migration zu Neon (kostenloser Tier, autoscaling Compute) war günstiger, aber Neons Free Tier hat ein hartes **512MB Speicherlimit**. Der erste Migrationsversuch mit den originalen 1536-dim Embeddings scheiterte nach 58.000 von rund 95.000 Zeilen, weil die Rohdaten allein schon ~580MB brauchen.

**Lösung**: Alle Chunks mit `dimensions: 256` (statt der vollen 1536) neu embedden lassen. Ein Zwischenschritt bei 512 Dimensionen zeigte: pgvectors HNSW-Index speichert pro Knoten eine volle Vektorkopie, wodurch der Index fast so groß wie die Rohdaten selbst wird — bei 512 Dim landete die Gesamtgröße bei ~568MB, wieder über dem Limit. Bei 256 Dimensionen liegt die Gesamtgröße bei ~300MB, mit komfortablem Puffer. Auf Neons Compute baute der HNSW-Index in **2,5 Minuten** (vs. nie fertig auf Supabase Nano).

**Wichtig für zukünftige Ingestion**: `scripts/ingest.ts` muss ebenfalls `dimensions: 256` beim Embedding-Call verwenden (ist bereits so eingestellt) — sonst schlägt der Insert fehl, weil die Spalte `vector(256)` erwartet.

## Projektstruktur
```
src/
  lib/db.ts             # pg Connection Pool (DATABASE_URL)
  app/
    page.tsx             # Haupt-Suchseite (Client Component)
    page.module.css       # Styles
    api/
      search/route.ts     # Suchendpunkt (hybrid, semantic, exact)
      context/route.ts    # Kontext-Chunks für einen Zeitstempel
      episodes/route.ts   # Episodenliste
      speakers/route.ts   # Sprecher-Zuordnungen pro Episode
      stats/route.ts      # Öffentliche Statistiken (mit Postgres-Cache)
      admin/stats/route.ts # Meistgesuchte Begriffe (admin, ?pw=)
      log-search/route.ts # Anonyme Suchanfragen-Analytics
      keepalive/route.ts  # Cron-Endpunkt, hält die DB "warm"
      login/route.ts      # Passwortschutz-Login
      explain-match/route.ts # LLM-Erklärung "warum ist das relevant?"
  middleware.ts         # Passwort-Gate; Ausnahmen über src/lib/publicPaths.ts
  lib/publicPaths.ts    # isPublicPath (u. a. /wiki, /wiki/*)
  lib/safeNext.ts       # Login-Rücksprung ?next= (nur relative Pfade)
  lib/wiki/             # Wiki: segments, extract, llm, data, format (+ *.test.ts)
  app/wiki/             # Öffentliche Wiki-Seiten (siehe Abschnitt "Wiki")
scripts/
  ingest.ts             # Transkripte einlesen + embedden (RSS → Deepgram → OpenAI → Neon)
  extract_wiki.ts       # Rubrik-Einträge per LLM extrahieren (Wiki)
.github/workflows/
  ingest.yml            # Täglich: Ingestion (+ Wiki-Extraktion, continue-on-error)
  wiki-extract.yml      # Manuell: Wiki-Extraktion (dry_run standardmäßig an)
db/
  schema.sql            # Vollständiges Schema für Neon (einmalig ausführen bei Neuaufsetzung)
```

## Datenbank-Schema
Siehe `db/schema.sql` für die vollständige, aktuelle Definition. Kurzfassung:
```sql
episodes (id text PK, title, audio_url, pub_date, description, duration)
transcript_chunks (id uuid PK, episode_id FK, speaker, start_time, end_time, content, embedding vector(256))
speaker_mappings (episode_id, speaker_label, real_name)  -- manuelle Sprecher-Korrektur pro Episode
search_queries (query, search_type, created_at)          -- anonyme Analytics
app_cache (key, value jsonb, updated_at)                  -- Cache für /api/stats (24h TTL)
wiki_people (slug PK, ...)                                -- Personen der Rubrik "Sollten Sie kennen"
wiki_entries (rubric, episode_id, start_time, summary, quote, role, person_slug, ...) -- Rubrik-Einträge, keine Vektoren
```

Indizes: `transcript_chunks_embedding_hnsw_idx` (HNSW, Vektorsuche), `transcript_chunks_content_trgm_idx` (GIN Trigram, beschleunigt `ILIKE '%...%'` für Exakt-/Hybridsuche und die Wortzähl-Statistiken massiv), `transcript_chunks_episode_start_idx` (`episode_id, start_time`). Letzterer trägt die Wiki-Abfragen: `start_time` ist `numeric`, Vergleiche mit `float8`-Casts nutzen keinen Index; die Wiki-Joins arbeiten deshalb als LATERAL-Bereichsjoin über `(episode_id, start_time)`.

## Wiki (öffentlich, ohne Login)
Rubrik-Wiki zu zwei wiederkehrenden Segmenten: **„Sollten Sie kennen“** (Personen) und **„Die spinnen“** (Länder CH/AT/DE). Kein Volltext öffentlich, nur `summary` (2–3 Sätze) und `quote` (≤ 25 Wörter), jeder Eintrag mit `episode_id` + `start_time` als Beleg. Fußzeile: „Inoffizielles Fanprojekt – kein Angebot der ZEIT.“ + Link zur ZEIT-Serie.

- **Routen**: `/wiki`, `/wiki/sollten-sie-kennen`, `/wiki/die-spinnen`, `/wiki/person/[slug]`, `/wiki/folge/[id]`. Seiten sind `force-dynamic`; die Daten aus `src/lib/wiki/data.ts` liegen im Next-Datencache (`unstable_cache`, 6 h, Tag `wiki`). `src/app/robots.ts` lässt nur `/wiki` ohne Query-Varianten crawlen. Unbekannte `/wiki/*`-Pfade landen über `src/app/wiki/[...rest]` auf der Wiki-404.
- **Gate**: `isPublicPath` in `src/lib/publicPaths.ts` lässt genau `/wiki` und `/wiki/*` durch (nicht `/wikipedia`, nicht `/api/wiki`). Login-Rücksprung `?next=` läuft über `src/lib/safeNext.ts` (nur relative Pfade).
- **Tabellen**: `wiki_entries`, `wiki_people` (siehe Schema oben), Index `transcript_chunks_episode_start_idx`.
- **Extraktion**: `scripts/extract_wiki.ts` (Flags `--limit`, `--force`, `--dry-run`, `--episode`). Erkennung der Segmente in `src/lib/wiki/segments.ts`, genau ein Eintrag pro Folge und Rubrik. Anbieter über Env: `OPENAI_API_KEY` → `gpt-4o-mini`; sonst `GEMINI_API_KEY` → `gemini-2.5-flash`; sonst `MISTRAL_API_KEY` → `mistral-small-latest`; `LLM_PROVIDER` / `LLM_MODEL` überschreiben. Erster voller Lauf 09.12.2026 lokal mit Mistral small: 711 Einträge, 7 übersprungen (Kennen-Segmente über ein Nicht-Personen-Thema liefern einen leeren Titel).
- **Workflows**: `.github/workflows/wiki-extract.yml` (manuell, `dry_run` standardmäßig an) und ein Extraktionsschritt in `ingest.yml` (`continue-on-error`).
- **Tests**: `npm test` (node:test via tsx, `src/lib/*.test.ts` und `src/lib/*/*.test.ts`).

## Feed-Wechsel (Stand 09.12.2026)
Der ZEIT-Abo-Feed ist tot (403 seit 22.08.2026). Die Ingestion nutzt jetzt den öffentlichen Simplecast-Feed `https://feeds.simplecast.com/br4J_MDH` (GitHub-Secret `RSS_FEED_URL`). Er enthält nur die letzten ca. 4 Wochen — **der tägliche Workflow muss weiterlaufen**, sonst gehen Folgen verloren. Folgen aus dem alten Abo-Feed haben andere GUIDs; `scripts/ingest.ts` gleicht deshalb zusätzlich über normalisierten Titel bzw. Audio-URL ab. Lücke: ca. 11 Folgen vom 26.08. bis 11.11.2026 fehlen (kein Abo).

## Suchtypen
- `?type=semantic` (Sinnsuche) — OpenAI Embedding der Query, Cosine-Similarity via HNSW-Index
- `?type=exact` (Textsuche) — `ILIKE`, beschleunigt durch Trigram-Index
- `?type=hybrid` (beides kombiniert, Exakt-Treffer werden geboostet)

## Statistiken (`/api/stats`)
Berechnet u.a. Redeanteile pro Host/Jahr, ein "Wortgewitter" (Wortwolke der meistgenannten Themen), host-spezifische Signalwörter, grenzüberschreitende Ländernennungen und thematische "Duelle" (z.B. Velo 🇨🇭 vs. Fahrrad 🇩🇪/🇦🇹). Alle ~70 Wort-Zähl-Bedingungen werden in **einer** SQL-Abfrage mit `count(*) FILTER (WHERE ...)` berechnet (ein einziger Table-Scan statt ~70 Einzelabfragen). Ergebnis wird für 24h in `app_cache` zwischengespeichert, damit ein Vercel-Cold-Start nicht jedes Mal alles neu berechnet.

## Umgebungsvariablen (Vercel)
```
DATABASE_URL              # Neon Postgres Connection String
OPENAI_API_KEY
DEEPGRAM_API_KEY          # nur für scripts/ingest.ts (Transkription neuer Folgen)
RSS_FEED_URL              # öffentlicher Simplecast-Feed (siehe Feed-Wechsel)
MISTRAL_API_KEY / GEMINI_API_KEY  # optional, nur für scripts/extract_wiki.ts (Fallback zu OPENAI_API_KEY)
APP_PASSWORD              # Passwortschutz-Gate (Cookie-Session)
ADMIN_PASSWORD            # Schutz für /api/admin/stats
```
Alle Vercel-Env-Vars sind als "Sensitive" markiert → Werte können nicht per `vercel env pull` ausgelesen werden, nur zur Laufzeit in den Functions selbst.

## Deployment
- GitHub: `blumleo2004/transalpine-search`
- Vercel: automatisch bei Push auf `main`
- Cron: `/api/keepalive` (2×/Woche) hält die DB warm — **wichtig**: dieser Pfad muss in `src/middleware.ts` von der Passwort-Gate ausgenommen bleiben, sonst schlägt der Cron-Call mit 401 fehl, ohne dass die DB je erreicht wird (das war lange Zeit unbemerkt der Fall)
- `npm run dev` für lokale Entwicklung (braucht `DATABASE_URL` etc. in `.env.local`)
- `npm run ingest` für manuelle Ingestion neuer Episoden (`-- --pre-scan` für Dry-Run, `--force` zum Neu-Verarbeiten)

## Status (Stand: 09.12.2026)
- ✅ Sinnsuche funktioniert, ~60-100ms Antwortzeit
- ✅ Exakt-/Hybridsuche schnell dank Trigram-Index
- ✅ Statistiken laufen über effiziente Batch-Queries + Cache
- ✅ Kein Vendor-Lock mehr auf einen zu schwachen Free-Tier
- ✅ Visuelles Redesign live: eigenes Logo/Favicon, Bento-Grid-Stats-Hero, korrekte SVG-Flaggen, reduzierte Emoji-Nutzung, OG/Meta-Tags, Skeleton-Loader, ehrliche "Über dieses Projekt"-Seite (siehe `docs/superpowers/specs/2026-07-01-visual-redesign-and-stats-design.md`)
- ✅ Neue Statistiken: Ja-/Nein-/Aber-Zähler und Wortschatz-Vielfalt pro Host
- ✅ Öffentliches Wiki mit zwei Rubriken (711 Einträge), Feed auf Simplecast umgestellt
- **Offen (Leo)**: Die Workflow-Änderungen (`wiki-extract.yml`, Extraktionsschritt in `ingest.yml`) sind noch nicht gepusht, weil dem gh-Token der VM der Scope `workflow` fehlt: `gh auth refresh -h github.com -s workflow`.
- Offene Ideen für später: Sprecher-Mappings (`speaker_mappings`) sind aktuell leer — könnten UI-seitig befüllt werden, um "Sprecher 0/1/2"-Reste in älteren Folgen in echte Namen zu übersetzen.
