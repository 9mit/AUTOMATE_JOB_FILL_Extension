/** Retain application identifiers; never persist tracking or session credentials in keys. */
export function applicationUrl(url: string, includeStep = false): string {
  try {
    const parsed = new URL(url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(?:utm_.+|gclid|fbclid|session|sessionid|token|access_token|auth_token)$/i.test(key) ||
        (!includeStep && /^(?:step|page)$/i.test(key))) parsed.searchParams.delete(key);
    }
    parsed.username = ''; parsed.password = '';
    parsed.searchParams.sort();
    return parsed.href;
  } catch { return url; }
}

/**
 * Canonical application URL for deduplicating identical applications across
 * protocol, www prefix, trailing slashes, and empty hashes.
 */
export function canonicalApplicationUrl(url: string): string {
  const raw = (url || '').trim();
  if (!raw) return '';
  const withProto = raw.includes('://') ? raw : `https://${raw}`;
  const cleaned = applicationUrl(withProto, false);
  try {
    const parsed = new URL(cleaned);
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    }
    if (parsed.hash === '#') {
      parsed.hash = '';
    }
    return parsed.href;
  } catch {
    return cleaned.toLowerCase().replace(/\/+$/, '');
  }
}
