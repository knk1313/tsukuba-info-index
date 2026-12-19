import type { NextConfig } from "next";
import { HTML_LIMITED_BOTS } from "./src/lib/seo/bots";
import { gaMeasurementId } from "./src/lib/analytics";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  htmlLimitedBots: HTML_LIMITED_BOTS,
  outputFileTracingIncludes: { "/**/{opengraph,twitter}-image{,/**}": ["./public/og.png"] },
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production", { analytics: Boolean(gaMeasurementId()) }) }];
  },
};

export default nextConfig;
