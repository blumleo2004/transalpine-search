import Link from 'next/link';
import s from './wiki.module.css';

export default function WikiNotFound() {
  return (
    <div className={s.empty}>
      <p>
        <strong>Diesen Eintrag gibt es im Wiki nicht.</strong> Vielleicht wurde der Name anders geschrieben.
      </p>
      <div className={s.emptyActions}>
        <Link className={s.ghostBtn} href="/wiki/sollten-sie-kennen">
          Alle Vorgestellten
        </Link>
        <Link className={s.ghostBtn} href="/wiki">
          Zur Wiki-Übersicht
        </Link>
      </div>
    </div>
  );
}
