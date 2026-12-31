import type { NextConfig } from "next";
import { HTML_LIMITED_BOTS } from "./src/lib/seo/bots";
import { gaMeasurementId } from "./src/lib/analytics";
import { openToSearchEngines } from "./src/lib/seo/config";
import { ANY_VERSION, SHARE_IMAGE_ID } from "./src/lib/seo/paths";
import { securityHeaders } from "./src/lib/security-headers";
import { SECTIONS } from "./src/site/sections";

const nextConfig: NextConfig = {
  cacheComponents: true,
  htmlLimitedBots: HTML_LIMITED_BOTS,
  outputFileTracingIncludes: { "/**/{opengraph,twitter}-image{,/**}": ["./public/og.png"] },
  partialPrefetching: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: `/:section(${Object.keys(SECTIONS).join("|")})/:id([0-9a-f]{10})/:image((?:opengraph|twitter)-image[^/]*)/:version?`,
        destination: `/:section/:id${ANY_VERSION}/:image/${SHARE_IMAGE_ID}`,
      },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production", { analytics: Boolean(gaMeasurementId()), hidden: !openToSearchEngines() }) }];
  },
};

export default nextConfig;
