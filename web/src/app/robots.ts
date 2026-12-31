import type { MetadataRoute } from "next";
import { absoluteUrl, openToSearchEngines } from "@/lib/seo/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/canvas", "/search"] },
    ...(openToSearchEngines() ? { sitemap: absoluteUrl("/sitemap.xml") } : {}),
  };
}
