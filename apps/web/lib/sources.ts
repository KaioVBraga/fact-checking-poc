/** The host a source link points to, without "www." (the raw value if it is not a URL). */
export function sourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
