import type { NextConfig } from "next";

import { canonicalRedirects } from "./src/lib/canonical-host";

// Keep the controlled preview's generated files separate from normal builds.
const nextConfig: NextConfig = process.env.FUNNYSTUDY_SETTINGS_PREVIEW === "1"
  ? {
      distDir: ".next-settings-preview",
      typescript: { tsconfigPath: ".next-settings-preview/tsconfig.json" },
    }
  : {};

// Sign-in must start and end on the same address (see src/lib/canonical-host.ts).
nextConfig.redirects = async () =>
  canonicalRedirects({ siteUrl: process.env.NEXT_PUBLIC_SITE_URL, vercelEnv: process.env.VERCEL_ENV });

export default nextConfig;
