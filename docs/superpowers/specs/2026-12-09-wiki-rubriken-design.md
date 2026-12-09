# Wiki mit Rubriken — Design

Stand: 09.12.2026

## Warum

Das Archiv ist bisher nur über die Suche erreichbar. Leo will es zu einem Wiki ausbauen,
in dem man die wiederkehrenden Rubriken des Podcasts durchstöbern kann — allen voran
„Diese(n) … sollten Sie kennen“ und „Die spinnen, die …“. Das Wiki ist **öffentlich**
(Leos Entscheidung), die Suche bleibt hinter dem Passwort.

## Befund in den Daten (421 Folgen)

| Rubrik | Folgen | Ansage (wortgleich) |
|---|---|---|
| Sollten Sie kennen | ~368 | „Diesen Schweizer / Diese Österreicherin / Diesen Deutschen sollten Sie kennen.“ |
| Die spinnen | ~240 | „Die spinnen, die Österreicher / Schweizer / Deutschen.“ — Abschluss oft „…ihr spinnt.“ |

Die Ansage steht meist als eigener kurzer Abschnitt in `transcript_chunks` und liefert
damit Folge + Startzeit des Segments.

## Ziele

- Jede Rubrik-Folge als Eintrag: wer/worüber, Land, wer vorstellt, Kurzfassung, Sprungmarke in die Folge.
- Personenseiten: Steckbrief aus „Sollten Sie kennen“ + alle weiteren Erwähnungen im Archiv.
- Folgenseiten: Beschreibung, Rubriken der Folge, Sprecheranteile.
- Neue Folgen laufen automatisch mit (nach der täglichen Aufnahme).

## Nicht-Ziele

- Keine Bearbeitung durch Besucher (kein echtes Mitmach-Wiki).
- Keine Audiowiedergabe-Hosting; Sprungmarken verlinken auf die Suche bzw. das Original.
- Keine Neu-Transkription in diesem Schritt (eigenes Vorhaben „bessere Erkennung“).

## Anti-Ziele

- Kein Volltext-Transkript öffentlich: Seiten zeigen Kurzfassungen und kurze Zitate, nicht ganze Segmente.
- Keine Einträge ohne Beleg: Jeder Eintrag verweist auf Folge + Zeitstempel.

## Ansätze

1. **Extraktion per LLM als GitHub-Workflow, Seiten in der bestehenden Next.js-App** — gewählt.
   OpenAI-Key liegt schon als Secret dort, kein Schlüssel auf der VM; Wiki teilt DB und Deploy mit der Suche.
2. Extraktion lokal auf der VM — braucht den OpenAI-Key lokal, sonst gleich.
3. Eigenes Wiki-System (z. B. statische Seite / MediaWiki) — zweites Deployment, doppelte Datenhaltung, verworfen.

## Aufbau

**Erkennung der Segmente:** Regex auf `transcript_chunks.content`
(`diese[nr]? (schweizer|österreicher|deutsche)(in|n|r)? sollten sie kennen`,
`die spinnen,? die (österreicher|schweizer|deutschen)`). Pro Treffer die folgenden Abschnitte
bis ~5 Minuten bzw. bis zur nächsten Rubrik-Ansage als Segmenttext.

**Extraktion:** `scripts/extract_wiki.ts`, `gpt-4o-mini` mit JSON-Ausgabe.
- Sollten Sie kennen → `{ name, land, rolle (1 Satz), vorgestellt_von, zusammenfassung (2–3 Sätze), zitat (≤ 25 Wörter) }`
- Die spinnen → `{ land, ziel (wer), anlass (worum), zusammenfassung, zitat }`
Idempotent: bereits extrahierte Segmente (episode_id + start_time) werden übersprungen, `--force` erneuert.

**Tabellen (neu, in `db/schema.sql`):**
- `wiki_entries (id, rubric, episode_id, start_time, land, title, person_slug, presenter, summary, quote, raw jsonb, created_at)`
- `wiki_people (slug, name, land, role)` — aus den Einträgen zusammengeführt (gleiche Person in mehreren Folgen).

**Workflow:** `.github/workflows/wiki-extract.yml` (manuell + nach der täglichen Aufnahme als zweiter Schritt).

**Seiten** (Server Components, aus der DB gerendert, ISR):
`/wiki`, `/wiki/sollten-sie-kennen`, `/wiki/die-spinnen`, `/wiki/person/[slug]`, `/wiki/folge/[id]`.
`src/middleware.ts` nimmt `/wiki` vom Passwort aus. Fußzeile: inoffizielles Fanprojekt, Link zum offiziellen Podcast.

## Dem Bauenden überlassen

Layout im bestehenden Design-System (Tokens aus dem Redesign), Slug-Bildung, Personenzusammenführung
(Name normalisieren, bei Unklarheit getrennt lassen), Filter-UI, Umgang mit Segmenten, aus denen das Modell
keine Person/kein Ziel herauslesen kann (überspringen und protokollieren).
