import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import CountryFlag from '@/components/CountryFlag';
import { getPerson, type Mention } from '@/lib/wiki/data';
import { LAND_NAME, cleanQuote, cleanRole, cleanSummary, formatDate, formatTime, presenterUnsure, searchHref } from '@/lib/wiki/format';
import { EntryCard, PlayIcon, Speaker, Timeline, flagSize } from '../../ui';
import s from '../../wiki.module.css';

export const dynamic = 'force-dynamic';

type Props = { params: { slug: string } };

const MAX_EPISODES = 10;

// Metadaten und Seite teilen sich eine Abfrage pro Request.
const loadPerson = cache(getPerson);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadPerson(params.slug);
  if (!data) return { title: 'Nicht gefunden' };
  return { title: data.person.name, description: data.person.role ? cleanRole(data.person.role) : undefined };
}

function groupByEpisode(mentions: Mention[]) {
  const groups: { episode_id: string; episode_title: string; pub_date: string; duration: number | null; items: Mention[] }[] = [];
  for (const m of mentions) {
    let g = groups.find((x) => x.episode_id === m.episode_id);
    if (!g) {
      g = { episode_id: m.episode_id, episode_title: m.episode_title, pub_date: m.pub_date, duration: m.duration, items: [] };
      groups.push(g);
    }
    g.items.push(m);
  }
  return groups;
}

export default async function PersonPage({ params }: Props) {
  const data = await loadPerson(params.slug);
  if (!data) notFound();
  const { person, entries, mentions } = data;
  const [main, ...more] = entries;
  const searchName = `/?q=${encodeURIComponent(person.name)}&type=exact`;

  const groups = groupByEpisode(mentions);
  const entryEpisodes = new Set(entries.map((e) => e.episode_id));
  const onlyInEntryEpisodes = groups.every((g) => entryEpisodes.has(g.episode_id));
  const shownGroups = groups.slice(0, MAX_EPISODES);

  return (
    <div data-rubric="kennen">
      <div className={s.crumbs}>
        <Link href="/wiki">Wiki</Link> / <Link href="/wiki/sollten-sie-kennen">Sollten Sie kennen</Link> / {person.name}
      </div>

      <header className={s.personHead}>
        {main && (
          <p className={s.personFormula}>
            <CountryFlag country={person.land} size={flagSize(person.land, 20)} />
            {main.formula}
          </p>
        )}
        <h1 className={s.personName}>{person.name}</h1>
        {(person.role ?? main?.role) && <p className={s.personRole}>{cleanRole(person.role ?? main?.role ?? '')}</p>}
      </header>

      {main && (
        <div className={s.personGrid}>
          <div className={s.personBody}>
            <p className={s.entrySummary}>{cleanSummary(main.summary)}</p>
            {main.quote && <blockquote className={s.quote}>„{cleanQuote(main.quote)}“</blockquote>}
          </div>
          <aside className={s.factCard} aria-label="Steckbrief">
            <dl className={s.metaItem}>
              <dt>Land</dt>
              <dd className={s.landValue}>
                <CountryFlag country={person.land} size={flagSize(person.land, 17)} decorative />
                {LAND_NAME[person.land]}
              </dd>
            </dl>
            <dl className={s.metaItem}>
              <dt>Vorgestellt von</dt>
              <dd>
                <Speaker name={main.presenter} rubric={main.rubric} land={main.land} />
                {presenterUnsure(main.rubric, main.land, main.presenter) && (
                  <small>Sprecher automatisch erkannt, kann falsch sein</small>
                )}
              </dd>
            </dl>
            <dl className={s.metaItem}>
              <dt>Folge</dt>
              <dd>
                <Link href={`/wiki/folge/${encodeURIComponent(main.episode_id)}`}>{main.episode_title}</Link>
                <small>
                  {formatDate(main.pub_date)} · ab {formatTime(main.start_time)}
                </small>
              </dd>
            </dl>
            <Link className={s.playBtn} href={searchHref(main.episode_id, main.start_time)}>
              <PlayIcon />
              In der Suche öffnen
            </Link>
          </aside>
        </div>
      )}

      {more.length > 0 && (
        <section className={s.moreSection} aria-labelledby="h-more">
          <h2 className={s.sectionTitle} id="h-more">
            Weitere Vorstellungen
          </h2>
          <div className={s.entries}>
            {more.map((e) => (
              <EntryCard key={e.id} entry={e} headingLevel={3} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="h-mentions">
        <h2 className={s.sectionTitle} id="h-mentions">
          Erwähnungen im Archiv
          {mentions.length > 0 && (
            <span className={s.sectionHint}>
              {mentions.length === 30 ? 'erste 30 Stellen' : `${mentions.length} ${mentions.length === 1 ? 'Stelle' : 'Stellen'}`} in{' '}
              {groups.length} {groups.length === 1 ? 'Folge' : 'Folgen'}
            </span>
          )}
        </h2>

        {shownGroups.map((g) => {
          const duration = g.duration ?? Math.max(...g.items.map((m) => m.start_time)) + 60;
          const rubricTimes = entries.filter((e) => e.episode_id === g.episode_id).map((e) => e.start_time);
          const ticks = [
            ...g.items.map((m) => ({ time: m.start_time })),
            ...rubricTimes.map((t) => ({ time: t, rubric: 'kennen' as const })),
          ];
          return (
            <div key={g.episode_id} className={s.mention}>
              <div className={s.mentionHead}>
                <Link className={s.mentionTitle} href={`/wiki/folge/${encodeURIComponent(g.episode_id)}`}>
                  {g.episode_title}
                </Link>
                <span className={s.mentionDate}>{formatDate(g.pub_date)}</span>
              </div>
              <Timeline
                duration={duration}
                ticks={ticks}
                label={`Fundstellen bei ${g.items.map((m) => formatTime(m.start_time)).join(', ')} von ${formatTime(duration)}`}
              />
              <ul className={s.snippets}>
                {g.items.map((m, i) => (
                  <li key={i}>
                    <Link href={searchHref(m.episode_id, m.start_time)} title="In der Suche öffnen">
                      <time>{formatTime(m.start_time)}</time>
                    </Link>
                    <span>{m.snippet}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        {mentions.length === 0 ? (
          <p className={s.mentionNote}>
            Der Name „{person.name}“ steht so nicht im Transkript, die Spracherkennung schreibt Namen oft anders.{' '}
            <Link href={searchName}>In der Suche nach „{person.name}“ suchen</Link>
          </p>
        ) : onlyInEntryEpisodes ? (
          <p className={s.mentionNote}>
            Außerhalb {entryEpisodes.size === 1 ? 'dieser Folge' : 'dieser Folgen'} kommt {person.name} im Archiv nicht vor.{' '}
            <Link href={searchName}>In der Suche nach „{person.name}“ suchen</Link>
          </p>
        ) : (
          (groups.length > MAX_EPISODES || mentions.length === 30) && (
            <p className={s.mentionNote}>
              <Link href={searchName}>Weitere in der Suche</Link>
            </p>
          )
        )}
      </section>
    </div>
  );
}
