// Google sign-in stores a one-time secret in a cookie on the address the visitor
// started from, then returns them to NEXT_PUBLIC_SITE_URL. If those are two
// different addresses (a Vercel deployment link or alias versus the main one),
// the secret is missing on return and the first sign-in fails. So on production,
// visitors are moved to the main address before anything else happens.

export function canonicalRedirectUrl({
  requestUrl,
  host,
  siteUrl,
  vercelEnv,
}: {
  /** The full URL being requested. */
  requestUrl: string;
  /** The Host header the visitor used. */
  host: string | null;
  siteUrl: string | undefined;
  /** "production" | "preview" | "development" | undefined */
  vercelEnv: string | undefined;
}): string | null {
  // Previews and local development keep their own addresses.
  if (vercelEnv !== "production" || !host || !siteUrl?.trim()) return null;

  let site: URL;
  try {
    site = new URL(siteUrl.trim());
  } catch {
    return null;
  }
  // A leftover localhost setting must never send real visitors to their own machine.
  if (site.hostname === "localhost" || site.hostname === "127.0.0.1") return null;
  if (site.host.toLowerCase() === host.toLowerCase()) return null;

  const target = new URL(requestUrl);
  target.protocol = site.protocol;
  target.hostname = site.hostname;
  target.port = site.port;
  return target.toString();
}
