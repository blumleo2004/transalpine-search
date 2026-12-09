import type { Metadata } from 'next';
import Link from 'next/link';
import Logo from '@/components/Logo';
import s from './wiki.module.css';

const WIKI_DESCRIPTION =
  'Alle Beiträge der Rubriken „Diese … sollten Sie kennen“ und „Die spinnen, die …“ aus dem Podcast „Servus. Grüezi. Hallo.“ – mit Folge und Minute.';

// Eigene Metadaten: ersetzt Titel und openGraph der Wurzel (dort steht die veraltete Folgenzahl).
export const metadata: Metadata = {
  title: { default: 'Wiki · Transalpine', template: '%s · Wiki · Transalpine' },
  description: WIKI_DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: 'Transalpine',
    title: 'Transalpine Wiki',
    description: WIKI_DESCRIPTION,
    images: ['/og-image.svg'],
  },
};

export default function WikiLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.shell}>
      <header className={s.topbar}>
        <Link className={s.brand} href="/wiki">
          <Logo size={30} />
          Transalpine <small>Servus. Grüezi. Hallo. durchsuchen</small>
        </Link>
        <nav className={s.topnav} aria-label="Hauptnavigation">
          <Link href="/">Suche</Link>
          <Link href="/wiki" aria-current="page">Wiki</Link>
        </nav>
      </header>
      <main className={s.main}>{children}</main>
      <footer className={s.footer}>
        <span>Inoffizielles Fanprojekt – kein Angebot der ZEIT.</span>
        <a href="https://www.zeit.de/serie/servus-gruezi-hallo">„Servus. Grüezi. Hallo.“ bei ZEIT ONLINE</a>
      </footer>
    </div>
  );
}
