'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import s from './wiki.module.css';

export default function WikiError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  // Serverdaten neu holen und die Grenze zurücksetzen
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return (
    <div className={s.empty} role="alert">
      <p>
        <strong>Das Wiki konnte gerade nicht geladen werden.</strong> Vermutlich ist die Datenbank kurz nicht
        erreichbar. Bitte gleich noch einmal versuchen.
      </p>
      <div className={s.emptyActions}>
        <button className={s.ghostBtn} type="button" onClick={retry}>
          Erneut versuchen
        </button>
      </div>
    </div>
  );
}
