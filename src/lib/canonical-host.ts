// Google sign-in stores a one-time secret in a cookie on the address the visitor
// started from, then returns them to NEXT_PUBLIC_SITE_URL. If those are two
// different addresses (a Vercel deployment link or alias versus the main one),
// the secret is missing on return and the first sign-in fails. So on production,
// visitors are moved to the main address before anything else happens.
//
// These are next.config.ts redirect rules, so they need no proxy and no imports.

export type CanonicalRedirect = {
  source: string;
  missing: Array<{ type: "host"; value: string }>;
  destination: string;
  permanent: false;
};

export function canonicalRedirects({
  siteUrl,
  vercelEnv,
}: {
  siteUrl: string | undefined;
  /** "production" | "preview" | "development" | undefined */
  vercelEnv: string | undefined;
}): CanonicalRedirect[] {
  // Previews and local development keep their own addresses.
  if (vercelEnv !== "production" || !siteUrl?.trim()) return [];

  let site: URL;
  try {
    site = new URL(siteUrl.trim());
  } catch {
    return [];
  }
  // A leftover localhost setting must never send real visitors to their own machine.
  if (site.hostname === "localhost" || site.hostname === "127.0.0.1") return [];

  // Applies only when the Host header is NOT the main one, so it cannot loop.
  const missing = [{ type: "host" as const, value: site.hostname.split(".").join("\\.") }];

  return [
    { source: "/", missing, destination: `${site.origin}/`, permanent: false },
    // API routes (including scheduled jobs) and build assets are left alone.
    {
      source: "/:first((?!api/|api$|_next/|_next$)[^/]+)/:rest*",
      missing,
      destination: `${site.origin}/:first/:rest*`,
      permanent: false,
    },
  ];
}
