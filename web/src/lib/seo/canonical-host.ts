export function canonicalRedirect(url: URL, siteUrl: string | undefined, vercelEnv: string | undefined): URL | null {
  if (vercelEnv !== "production" || !siteUrl || !URL.canParse(siteUrl)) return null;
  const site = new URL(siteUrl);
  if (site.protocol !== "https:" || url.host === site.host) return null;
  return new URL(`${url.pathname}${url.search}`, site.origin);
}
