import { notFound } from 'next/navigation';

/** Unbekannte /wiki/…-Pfade: Wiki-404 mit Kopf- und Fußzeile statt der globalen 404. */
export default function WikiCatchAll() {
  notFound();
}
