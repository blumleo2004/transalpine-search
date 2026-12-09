import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getEpisode } from '@/lib/wiki/data';
import { formatDate, formatTime, hostKey } from '@/lib/wiki/format';
import { EntryCard, Timeline } from '../../ui';
import s from '../../wiki.module.css';

export const dynamic = 'force-dynamic';

type Props = { params: { id: string } };

const loadEpisode = cache(getEpisode);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ep = await loadEpisode(params.id);
  if (!ep) return { title: 'Nicht gefunden' };
  return { title: ep.title };
}

/** Kleine Sprecheranteile (Gast, Sprecher N, N/A …) zu „Gast/Unbekannt“ zusammenfassen. */
function shares(speakerShare: { speaker: string; seconds: number }[]) {
  const total = speakerShare.reduce((a, x) => a + x.seconds, 0) || 1;
  const hosts = speakerShare.filter((x) => hostKey(x.speaker));
  const rest = speakerShare.filter((x) => !hostKey(x.speaker)).reduce((a, x) => a + x.seconds, 0);
  const rows: { name: string; key: string; pct: number }[] = hosts.map((x) => ({
    name: x.speaker,
    key: hostKey(x.speaker) ?? 'unknown',
    pct: (x.seconds / total) * 100,
  }));
  if (rest > 0) rows.push({ name: 'Gast/Unbekannt', key: 'unknown', pct: (rest / total) * 100 });
  return rows;
}

export default async function EpisodePage({ params }: Props) {
  const ep = await loadEpisode(params.id);
  if (!ep) notFound();

  const share = shares(ep.speakerShare);
  // Ältere Folgen haben nur den Feednamen als Beschreibung; einfache Zeilenumbrüche aus dem Feed glätten.
  const description = /^(alpenpod?cast|politikpodcast)$/i.test(ep.description.trim()) ? '' : ep.description.replace(/\n(?!\n)/g, ' ');
  const lastEntry = Math.max(0, ...ep.entries.map((e) => e.start_time));
  const duration = ep.duration && ep.duration > lastEntry ? ep.duration : lastEntry + 60;

  return (
    <div>
      <div className={s.crumbs}>
        <Link href="/wiki">Wiki</Link> / Folge
      </div>

      <header className={s.personHead}>
        <p className={s.episodeMeta}>
          {formatDate(ep.pub_date)}
          {ep.duration ? ` · ${Math.round(ep.duration / 60)} Minuten` : ''}
        </p>
        <h1 className={s.episodeTitle}>{ep.title}</h1>
        {description && <p className={s.episodeDesc}>{description}</p>}
      </header>

      {share.length > 0 && (
        <section className={s.episodeSection} aria-labelledby="h-share">
          <h2 className={s.sectionTitle} id="h-share">
            Sprecheranteile <span className={s.sectionHint}>automatisch erkannt</span>
          </h2>
          <div className={s.shareBar} role="img" aria-label={share.map((x) => `${x.name} ${Math.round(x.pct)} %`).join(', ')}>
            {share.map((x) => (
              <span key={x.name} className={s.shareSeg} data-host={x.key} style={{ width: `${x.pct}%` }} />
            ))}
          </div>
          <ul className={s.shareLegend}>
            {share.map((x) => (
              <li key={x.name} data-host={x.key}>
                {x.name} <b>{Math.round(x.pct)} %</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={s.episodeSection} aria-labelledby="h-rubrics">
        <h2 className={s.sectionTitle} id="h-rubrics">
          Rubriken in dieser Folge
        </h2>
        {ep.entries.length === 0 ? (
          <p className={s.mentionNote}>
            In dieser Folge gab es keine der beiden Rubriken.{' '}
            <Link href={`/?episode=${encodeURIComponent(ep.id)}&t=0`}>Folge in der Suche öffnen</Link>
          </p>
        ) : (
          <>
            <Timeline
              duration={duration}
              ticks={ep.entries.map((e) => ({ time: e.start_time, rubric: e.rubric }))}
              label={`Rubriken bei ${ep.entries.map((e) => formatTime(e.start_time)).join(', ')} von ${formatTime(duration)}`}
            />
            <div className={s.entries}>
              {ep.entries.map((e) => (
                <EntryCard key={e.id} entry={e} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
