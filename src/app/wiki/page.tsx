import type { Metadata } from 'next';
import Link from 'next/link';
import CountryFlag from '@/components/CountryFlag';
import { getOverview } from '@/lib/wiki/data';
import { HOSTS, LANDS, formatDate, formatTime } from '@/lib/wiki/format';
import { entryHref, flagSize } from './ui';
import s from './wiki.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: { absolute: 'Wiki · Transalpine' } };

const KENNEN_SLOT = { CH: 'Schweizerin', AT: 'Österreicherin', DE: 'Deutsche' } as const;
const SPINNEN_SLOT = { CH: 'Schweizer.', AT: 'Österreicher.', DE: 'Deutschen.' } as const;

export default async function WikiOverview() {
  const { counts, byLand, latest, hosts } = await getOverview();

  return (
    <>
      <div className={s.wikiIntro}>
        <h1>Wiki</h1>
        <p>
          In zwei wiederkehrenden Rubriken stellen die Hosts jemanden aus ihrem Land vor oder machen sich über eines der
          drei Länder lustig. Hier stehen alle diese Beiträge, mit Folge und Minute zum Nachhören.
        </p>
      </div>

      <section className={s.formulas} aria-label="Rubriken">
        <article className={s.formula} data-rubric="kennen">
          <h2 className={s.formulaText}>
            <span>Diese</span>
            <span className={s.slot}>
              {LANDS.map((l) => (
                <Link key={l} href={`/wiki/sollten-sie-kennen?land=${l}`} rel="nofollow">
                  <CountryFlag country={l} size={flagSize(l, 22)} decorative />
                  {KENNEN_SLOT[l]}
                  <span className={s.slotCount}>{byLand.kennen[l]}</span>
                </Link>
              ))}
            </span>
            <span>sollten Sie kennen.</span>
          </h2>
          <div className={s.formulaFoot}>
            <p>
              {counts.kennen} Folgen. Ein Host stellt eine Person vor, manchmal auch einen Berg oder einen Laut.
            </p>
            <Link className={s.go} href="/wiki/sollten-sie-kennen">
              Alle Vorgestellten
            </Link>
          </div>
        </article>

        <article className={s.formula} data-rubric="spinnen">
          <h2 className={s.formulaText}>
            <span>Die spinnen, die</span>
            <span className={s.slot}>
              {LANDS.map((l) => (
                <Link key={l} href={`/wiki/die-spinnen?land=${l}`} rel="nofollow">
                  <CountryFlag country={l} size={flagSize(l, 22)} decorative />
                  {SPINNEN_SLOT[l]}
                  <span className={s.slotCount}>{byLand.spinnen[l]}</span>
                </Link>
              ))}
            </span>
          </h2>
          <div className={s.formulaFoot}>
            <p>{counts.spinnen} Folgen. Ein Host nimmt sich vor, was in einem der drei Länder gerade schiefläuft.</p>
            <Link className={s.go} href="/wiki/die-spinnen">
              Alle Lästereien
            </Link>
          </div>
        </article>
      </section>

      <section aria-labelledby="h-hosts">
        <h2 className={s.sectionTitle} id="h-hosts">
          Die drei am Mikrofon
        </h2>
        <div className={s.hosts}>
          {HOSTS.map((h) => {
            const n = hosts.find((x) => x.name === h.name) ?? { kennen: 0, spinnen: 0 };
            return (
              <div key={h.key} className={s.host} data-host={h.key}>
                <div className={s.hostHead}>
                  <CountryFlag country={h.land} size={flagSize(h.land, 20)} />
                  <span className={s.hostName}>{h.name}</span>
                </div>
                <div className={s.hostCity}>{h.city}</div>
                <div className={s.hostLinks}>
                  <Link href={`/wiki/sollten-sie-kennen?von=${h.slug}`} rel="nofollow">
                    Vorgestellt <b>{n.kennen}</b>
                  </Link>
                  <Link href={`/wiki/die-spinnen?von=${h.slug}`} rel="nofollow">
                    Gelästert <b>{n.spinnen}</b>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="h-recent">
        <h2 className={s.sectionTitle} id="h-recent">
          Neu im Wiki <span className={s.sectionHint}>nach Erscheinungsdatum</span>
        </h2>
        {latest.length === 0 ? (
          <div className={s.empty}>
            <p>Noch keine Einträge. Das Wiki wird gerade aus dem Archiv aufgebaut.</p>
          </div>
        ) : (
          <div className={s.recent}>
            {latest.map((e) => (
              <Link key={e.id} className={s.recentRow} data-rubric={e.rubric} href={entryHref(e)} prefetch={false}>
                <span className={s.recentDate}>{formatDate(e.pub_date)}</span>
                <span className={s.recentMain}>
                  <span className={s.recentKicker}>{e.formula}</span>
                  <span className={s.recentTitle}>{e.title}</span>
                </span>
                <span className={s.recentTime}>{formatTime(e.start_time)}</span>
              </Link>
            ))}
          </div>
        )}
        <p className={s.gapNote}>Folgen von Ende August bis Mitte November 2026 fehlen im Archiv.</p>
      </section>
    </>
  );
}
