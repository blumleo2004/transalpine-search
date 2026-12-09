import Link from 'next/link';
import CountryFlag from '@/components/CountryFlag';
import type { WikiEntry } from '@/lib/wiki/data';
import type { Land, Rubric } from '@/lib/wiki/segments';
import { cleanQuote, cleanRole, cleanSummary, formatDate, formatTime, hostKey, presenterUnsure, searchHref } from '@/lib/wiki/format';
import s from './wiki.module.css';

export function PlayIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 1.2v9.6L10.5 6z" fill="currentColor" />
    </svg>
  );
}

export function flagSize(land: Land, base: number) {
  // CH ist quadratisch und wirkt größer – etwas kleiner setzen
  return land === 'CH' ? base - 2 : base;
}

export function Speaker({ name, rubric, land }: { name: string | null; rubric: Rubric; land: Land }) {
  if (!name) return <span className={s.speaker} data-host="unknown">unbekannt</span>;
  const unsure = presenterUnsure(rubric, land, name);
  return (
    <span
      className={`${s.speaker} ${unsure ? s.unsure : ''}`}
      data-host={hostKey(name) ?? 'unknown'}
      title={unsure ? 'Sprecher automatisch erkannt, kann falsch sein' : undefined}
    >
      {name}
    </span>
  );
}

/** Link zur Detailseite eines Eintrags: Personenseite (kennen) oder Folge. */
export function entryHref(e: WikiEntry): string {
  return e.person_slug
    ? `/wiki/person/${encodeURIComponent(e.person_slug)}`
    : `/wiki/folge/${encodeURIComponent(e.episode_id)}`;
}

export function EntryCard({ entry: e, headingLevel = 2 }: { entry: WikiEntry; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className={s.entry} data-rubric={e.rubric}>
      <div>
        <p className={s.entryFormula}>
          <CountryFlag country={e.land} size={flagSize(e.land, 17)} />
          {e.formula}
        </p>
        <H className={s.entryName}>
          <Link href={entryHref(e)} prefetch={false}>{e.title}</Link>
        </H>
        {e.role && (
          <p className={s.entryRole}>
            {e.rubric === 'spinnen' ? `Anlass: ${cleanRole(e.role).replace(/^Anlass:\s*/i, '')}` : cleanRole(e.role)}
          </p>
        )}
        <p className={s.entrySummary}>{cleanSummary(e.summary)}</p>
        {/* Keine Zuschreibung (R12): oft spricht die vorgestellte Person selbst, die Sprechererkennung ist unzuverlässig. */}
        {e.quote && <blockquote className={s.quote}>„{cleanQuote(e.quote)}“</blockquote>}
      </div>
      <dl className={s.entryAside}>
        <div className={s.metaItem}>
          <dt>{e.rubric === 'spinnen' ? 'Lästert' : 'Vorgestellt von'}</dt>
          <dd>
            <Speaker name={e.presenter} rubric={e.rubric} land={e.land} />
          </dd>
        </div>
        <div className={s.metaItem}>
          <dt>Folge</dt>
          <dd>
            <Link href={`/wiki/folge/${encodeURIComponent(e.episode_id)}`} prefetch={false}>
              {e.episode_title}
            </Link>
            <small>
              {formatDate(e.pub_date)} · ab {formatTime(e.start_time)}
            </small>
          </dd>
        </div>
        {/* Suche liegt hinter dem Login: nicht vorladen, nicht crawlen. */}
        <Link className={s.playBtn} href={searchHref(e.episode_id, e.start_time)} prefetch={false} rel="nofollow">
          <PlayIcon />
          In der Suche öffnen
        </Link>
      </dl>
    </article>
  );
}

export function Timeline({
  duration,
  ticks,
  label,
}: {
  duration: number;
  ticks: { time: number; rubric?: Rubric }[];
  label: string;
}) {
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / duration) * 100)).toFixed(2)}%`;
  return (
    <>
      <div className={s.timeline} role="img" aria-label={label}>
        {ticks.map((t, i) => (
          <span
            key={i}
            className={`${s.tick} ${t.rubric ? s.rubricTick : ''}`}
            data-rubric={t.rubric}
            style={{ left: pct(t.time) }}
          />
        ))}
      </div>
      <div className={s.timelineScale}>
        <span>0:00</span>
        <span>{formatTime(duration)}</span>
      </div>
    </>
  );
}
