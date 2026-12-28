import type { NextConfig } from "next";
import { HTML_LIMITED_BOTS } from "./src/lib/seo/bots";
import { gaMeasurementId } from "./src/lib/analytics";
import { SHARE_IMAGE_ID } from "./src/lib/seo/paths";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  htmlLimitedBots: HTML_LIMITED_BOTS,
  outputFileTracingIncludes: { "/**/{opengraph,twitter}-image{,/**}": ["./public/og.png"] },
  partialPrefetching: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/:section(events|facilities|spots|workspaces)/:id/:image((?:opengraph|twitter)-image[^/]*)",
        destination: `/:section/:id/:image/${SHARE_IMAGE_ID}`,
      },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production", { analytics: Boolean(gaMeasurementId()) }) }];
  },
};

export default nextConfig;
