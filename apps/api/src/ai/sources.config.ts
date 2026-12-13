/**
 * Where evidence may come from (F7, ruled 2026-12-13): Brazilian fact-checkers and
 * official sources. Sent to the web search tool as `allowed_domains`, and enforced
 * again on the sources returned.
 */
export const ALLOWED_DOMAINS = [
  'lupa.uol.com.br',
  'aosfatos.org',
  'g1.globo.com',
  'ibge.gov.br',
  'gov.br',
] as const;

/** True when the URL's host is an allowed domain or one of its subdomains. */
export function isAllowedSource(url: string): boolean {
  let host: string;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    host = parsed.hostname.toLowerCase();
  } catch {
    return false;
  }
  return ALLOWED_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
