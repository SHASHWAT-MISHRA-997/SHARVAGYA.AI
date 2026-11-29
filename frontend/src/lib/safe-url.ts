/**
 * Client-side guard for every external link we render.
 *
 * The backend already classifies sources by their real domain and drops
 * look-alike/phishing domains; this is the last line of defence in the
 * browser: only plain https links to a named host are ever clickable.
 * `javascript:`, `data:`, credential-smuggling (`https://bank.com@evil.com`)
 * and raw-IP links are refused.
 */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  const host = url.hostname;
  if (!host || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return null;
  return url.toString();
}

/** Props for an external anchor; spread onto <a>. Returns null when unsafe. */
export function externalLinkProps(value: unknown) {
  const href = safeExternalUrl(value);
  if (!href) return null;
  return { href, target: '_blank', rel: 'noopener noreferrer nofollow' } as const;
}
