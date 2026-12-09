import Link from 'next/link';
import CountryFlag from '@/components/CountryFlag';
import { listEntries, type SortOrder } from '@/lib/wiki/data';
import type { Land, Rubric } from '@/lib/wiki/segments';
import { HOSTS, LANDS, LAND_DAT, LAND_NAME, parseLand, spinnenFormula } from '@/lib/wiki/format';
import { EntryCard, flagSize } from './ui';
import SortSelect from './SortSelect';
import s from './wiki.module.css';

export const PAGE_SIZE = 30;

type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export interface ListFilters {
  land?: Land;
  von?: (typeof HOSTS)[number];
  sort: SortOrder;
  page: number;
}

export function parseFilters(sp: SearchParams): ListFilters {
  const vonSlug = first(sp.von);
  const sortRaw = first(sp.sort);
  const page = Number.parseInt(first(sp.seite) ?? '1', 10);
  return {
    land: parseLand(sp.land),
    von: HOSTS.find((h) => h.slug === vonSlug),
    sort: sortRaw === 'alt' || sortRaw === 'name' ? sortRaw : 'neu',
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

const CONFIG = {
  kennen: {
    path: '/wiki/sollten-sie-kennen',
    crumb: 'Sollten Sie kennen',
    title: (_land?: Land) => 'Diese Menschen sollten Sie kennen.',
    intro: 'Ein Host stellt jemanden aus seinem Land vor, meist eine Person, manchmal einen Berg, einen Laut oder eine Erfindung.',
    byLabel: 'Vorgestellt von',
    byPhrase: 'vorgestellt von',
    emptyHint: 'Die Hosts stellen meist jemanden aus dem eigenen Land vor.',
  },
  spinnen: {
    path: '/wiki/die-spinnen',
    crumb: 'Die spinnen',
    title: (land?: Land) => (land ? spinnenFormula(land) : 'Die spinnen, die Nachbarn.'),
    intro: 'Ein Host nimmt sich vor, was in einem der drei Länder gerade schiefläuft, meist beim Nachbarn, manchmal im eigenen Land.',
    byLabel: 'Lästert',
    byPhrase: 'gelästert von',
    emptyHint: '',
  },
} as const;

export function rubricTitle(rubric: Rubric, sp: SearchParams): string {
  const { land } = parseFilters(sp);
  const base = rubric === 'kennen' ? 'Sollten Sie kennen' : 'Die spinnen';
  return land ? `${base}: ${LAND_NAME[land]}` : base;
}

export default async function RubricList({ rubric, searchParams }: { rubric: Rubric; searchParams: SearchParams }) {
  const cfg = CONFIG[rubric];
  const f = parseFilters(searchParams);
  const entries = await listEntries(rubric, f.land, { presenter: f.von?.name, sort: f.sort });

  const pages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const page = Math.min(f.page, pages);
  const shown = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const href = (o: { land?: Land | null; von?: string | null; sort?: SortOrder; page?: number }) => {
    const q = new URLSearchParams();
    const land = o.land === undefined ? f.land : o.land;
    const von = o.von === undefined ? f.von?.slug : o.von;
    const sort = o.sort ?? f.sort;
    if (land) q.set('land', land);
    if (von) q.set('von', von);
    if (sort !== 'neu') q.set('sort', sort);
    if (o.page && o.page > 1) q.set('seite', String(o.page));
    const qs = q.toString();
    return qs ? `${cfg.path}?${qs}` : cfg.path;
  };

  const filterWords = [
    f.land ? `aus ${LAND_DAT[f.land]}` : null,
    f.von ? `${cfg.byPhrase} ${f.von.name}` : null,
  ].filter(Boolean);
  const countText = `${entries.length} ${entries.length === 1 ? 'Eintrag' : 'Einträge'}${filterWords.length ? ' ' + filterWords.join(', ') : ''}`;
  const anyFilter = Boolean(f.land || f.von || f.sort !== 'neu');

  return (
    <div data-rubric={rubric}>
      <div className={s.crumbs}>
        <Link href="/wiki">Wiki</Link> / {cfg.crumb}
      </div>
      <div className={s.listHead}>
        <h1>{cfg.title(f.land)}</h1>
        <p>{cfg.intro}</p>
      </div>

      <form className={s.filters} aria-label="Filter" action={cfg.path} method="get">
        <div className={s.filterGroup}>
          <span className={s.filterLabel}>Land</span>
          <div className={s.countrySeg}>
            <Link href={href({ land: null })} rel="nofollow" aria-current={!f.land ? 'true' : undefined}>
              Alle
            </Link>
            {LANDS.map((l) => (
              <Link key={l} href={href({ land: l })} rel="nofollow" aria-current={f.land === l ? 'true' : undefined}>
                <CountryFlag country={l} size={flagSize(l, 17)} decorative />
                {LAND_NAME[l]}
              </Link>
            ))}
          </div>
        </div>
        <div className={s.filterGroup}>
          <span className={s.filterLabel}>{cfg.byLabel}</span>
          <div className={s.chips}>
            <Link className={s.chip} href={href({ von: null })} rel="nofollow" aria-current={!f.von ? 'true' : undefined}>
              <span className={s.dot} />
              Alle
            </Link>
            {HOSTS.map((h) => (
              <Link
                key={h.key}
                className={s.chip}
                data-host={h.key}
                href={href({ von: h.slug })}
                rel="nofollow"
                aria-current={f.von?.key === h.key ? 'true' : undefined}
              >
                <span className={s.dot} />
                {h.name}
              </Link>
            ))}
          </div>
        </div>
        <div className={s.filterGroup}>
          <label className={s.filterLabel} htmlFor="sort">
            Reihenfolge
          </label>
          <div className={s.sortForm}>
            {f.land && <input type="hidden" name="land" value={f.land} />}
            {f.von && <input type="hidden" name="von" value={f.von.slug} />}
            <SortSelect value={f.sort} />
            <noscript>
              <button className={s.ghostBtn} type="submit">
                Sortieren
              </button>
            </noscript>
          </div>
        </div>
      </form>

      <div className={s.resultMeta}>
        <span>{countText}</span>
        {anyFilter && <Link href={cfg.path}>Filter zurücksetzen</Link>}
      </div>

      {entries.length === 0 ? (
        <div className={s.empty}>
          {f.land || f.von ? (
            <p>
              Keine Einträge
              {f.land && (
                <>
                  {' '}aus {f.land === 'CH' ? 'der ' : ''}<strong>{LAND_NAME[f.land]}</strong>
                </>
              )}
              {f.von && (
                <>
                  {f.land ? ',' : ''} {cfg.byPhrase} <strong>{f.von.name}</strong>
                </>
              )}
              .{f.land && f.von && cfg.emptyHint ? ` ${cfg.emptyHint}` : ''}
            </p>
          ) : (
            <p>Noch keine Einträge. Das Wiki wird gerade aus dem Archiv aufgebaut.</p>
          )}
          {(f.land || f.von) && (
            <div className={s.emptyActions}>
              {f.land && f.von && (
                <Link className={s.ghostBtn} href={href({ von: null })} rel="nofollow">
                  Nur nach Land filtern
                </Link>
              )}
              <Link className={s.ghostBtn} href={cfg.path}>
                Filter zurücksetzen
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className={s.entries}>
          {shown.map((e) => (
            <EntryCard key={e.id} entry={e} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className={s.pager} aria-label="Seiten">
          {page > 1 && (
            <Link href={href({ page: page - 1 })} rel="nofollow" prefetch={false}>
              Zurück
            </Link>
          )}
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={href({ page: p })} rel="nofollow" prefetch={false} aria-current={p === page ? 'page' : undefined}>
              {p}
            </Link>
          ))}
          {page < pages && (
            <Link href={href({ page: page + 1 })} rel="nofollow" prefetch={false}>
              Weiter
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
