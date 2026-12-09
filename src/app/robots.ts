import type { MetadataRoute } from 'next';

/**
 * Nur das Wiki ist öffentlich und soll gecrawlt werden, ohne Filter-/Sortier-/Seiten-Varianten
 * (jede Variante wäre ein eigener DB-Treffer). Alles außerhalb von /wiki liegt hinter dem Login.
 * /_next/static/ bleibt erlaubt, damit Crawler die Wiki-Seiten mit CSS rendern können;
 * /og-image.svg und /icon.svg für Share-Karten und Favicons.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/wiki', '/_next/static/', '/og-image.svg', '/icon.svg'],
      disallow: ['/', '/api/', '/login', '/wiki?', '/wiki/*?'],
    },
  };
}
