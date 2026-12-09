# Transalpine Suchmaschine

Durchsuchbares Archiv des Podcasts **„Servus. Grüezi. Hallo.“** — über 420 Episoden, semantisch durchsuchbar. Dazu ein öffentliches Rubrik-Wiki unter `/wiki` („Sollten Sie kennen“, „Die spinnen“).

Privates Hobbyprojekt, kein offizielles Angebot der Podcast-Macher. Mehr dazu im "Über dieses Projekt"-Tab der App.

## Tech Stack

- Next.js 14 (App Router) + TypeScript
- [Neon](https://neon.tech) (Serverless Postgres + pgvector), Zugriff via `pg`
- OpenAI `text-embedding-3-small` (256 Dimensionen) für semantische Suche
- Deepgram für Transkription neuer Folgen
- Deployment: Vercel

## Setup

```bash
npm install
npm run dev
```

Benötigte Umgebungsvariablen in `.env.local`:

```
DATABASE_URL=postgresql://...        # Neon connection string
OPENAI_API_KEY=sk-...
DEEPGRAM_API_KEY=...                 # nur für npm run ingest
RSS_FEED_URL=https://feeds.simplecast.com/br4J_MDH   # öffentlicher Feed, nur ca. 4 Wochen
APP_PASSWORD=...                     # Zugriffsschutz der App
ADMIN_PASSWORD=...                   # Schutz für /api/admin/stats
```

## Datenbank neu aufsetzen

Vollständiges Schema in [`db/schema.sql`](db/schema.sql).

## Neue Episoden einlesen

```bash
npm run ingest -- --pre-scan   # Dry-Run, zeigt was fehlt
npm run ingest                 # tatsächliche Ingestion
```

## Wiki-Einträge extrahieren

```bash
npm run test                                  # Tests
npx tsx scripts/extract_wiki.ts --dry-run     # Flags: --limit --force --episode
```

Braucht `OPENAI_API_KEY`, `GEMINI_API_KEY` oder `MISTRAL_API_KEY`.

## Mehr Details

Technische Hintergründe, Migrationsgeschichte und Architekturentscheidungen: [`CLAUDE.md`](CLAUDE.md).
