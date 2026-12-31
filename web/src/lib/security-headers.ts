export interface Header {
  key: string;
  value: string;
}

const GA_SCRIPT = ["https://www.googletagmanager.com"];
const MAP_TILES = "https://cyberjapandata.gsi.go.jp";
const GA_BEACON = ["https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com"];

export function contentSecurityPolicy(production: boolean, { analytics = false }: { analytics?: boolean } = {}): string {
  const ga = (hosts: string[]) => (analytics ? hosts : []);
  const scripts = ["'self'", "'unsafe-inline'", ...(production ? [] : ["'unsafe-eval'"]), ...ga(GA_SCRIPT)];
  return [
    "default-src 'self'",
    `script-src ${scripts.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${["'self'", "data:", "blob:", MAP_TILES, ...ga(GA_BEACON)].join(" ")}`,
    "font-src 'self' data:",
    `connect-src ${["'self'", "https://*.supabase.co", ...ga(GA_BEACON)].join(" ")}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

export function securityHeaders(production: boolean, options: { analytics?: boolean; hidden?: boolean } = {}): Header[] {
  return [
    ...(options.hidden ? [{ key: "X-Robots-Tag", value: "noindex" }] : []),
    { key: "Content-Security-Policy", value: contentSecurityPolicy(production, options) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
