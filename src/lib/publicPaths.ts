// Pfade, die ohne Login erreichbar sind. Alles andere bleibt hinter dem Passwort.
const EXACT = new Set(['/icon.svg', '/og-image.svg', '/robots.txt', '/login', '/api/login', '/api/keepalive']);
const PREFIXES = ['/_next', '/static', '/favicon.ico'];

export function isPublicPath(pathname: string): boolean {
  if (EXACT.has(pathname)) return true;
  if (PREFIXES.some((p) => pathname.startsWith(p))) return true;
  // Öffentliches Wiki: genau /wiki oder darunter – nicht /wikipedia, nicht /api/wiki.
  return pathname === '/wiki' || pathname.startsWith('/wiki/');
}
