/**
 * Ziel nach dem Login: nur relative Pfade derselben Origin.
 * Abgelehnt werden u. a. „//host“ und „/\host“ (Protokoll-relativ), Schemata,
 * absolute URLs, Backslashes und Steuer-/Leerzeichen; Rückfall ist „/“.
 */
export function safeNext(value: string | string[] | null | undefined): string {
  const v = Array.isArray(value) ? value[0] : value;
  if (typeof v !== 'string' || v.length === 0 || v.length > 2048) return '/';
  if (!v.startsWith('/') || v.startsWith('//')) return '/';
  // Backslash wird von Browsern wie „/“ behandelt; Steuer- und Leerzeichen werden teils entfernt.
  if (/[\\\s\u0000-\u001f\u007f]/.test(v)) return '/';
  try {
    const base = 'http://same.origin';
    const url = new URL(v, base);
    if (url.origin !== base) return '/';
    // Kein Rücksprung auf die Login-Seite selbst
    if (url.pathname === '/login') return '/';
    // Erst die normalisierte Ausgabe zählt: „/.//x“, „/a/..//x“, „/%2e//x“ werden zu „//x“.
    const out = url.pathname + url.search + url.hash;
    if (!out.startsWith('/') || out.startsWith('//') || out.includes('\\')) return '/';
    return out;
  } catch {
    return '/';
  }
}
