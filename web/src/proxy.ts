import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminClaims } from "@/lib/admin/claims";
import { basicAuthConfig, isAuthorized } from "@/lib/basic-auth";
import { PUBLIC_CACHE_LIFE } from "@/lib/search/cache";
import { canonicalRedirect } from "@/lib/seo/canonical-host";
import { siteUrl } from "@/lib/seo/config";
import { createDetailGate, detailTarget } from "@/lib/seo/detail-gate";
import { isImpossiblePath } from "@/lib/seo/paths";
import { createRegionGate, regionCategoryKeys, regionTarget } from "@/lib/seo/region-gate";
import type { RegionCount } from "@/lib/search/repository";
import { publicClient } from "@/lib/supabase";
import { SITE } from "@/site";

const LOOKUP_TIMEOUT_MS = 3000;

const REMEMBER = { ttlMs: PUBLIC_CACHE_LIFE.revalidate * 1000, failureCooldownMs: 30_000, now: Date.now };

const hasPublicRecord = createDetailGate(
  async (id) => {
    const { data, error } = await publicClient()
      .from("entities")
      .select("kind")
      .eq("public_id", id)
      .limit(1)
      .abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS))
      .maybeSingle();
    if (error) throw new Error(error.message);
    return typeof data?.kind === "string" ? data.kind : null;
  },
  REMEMBER,
);

const hasRegion = createRegionGate(
  {
    slugs: async () => {
      const { data, error } = await publicClient().rpc("list_regions").abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS));
      if (error) throw new Error(error.message);
      if (!Array.isArray(data)) throw new Error("no list");
      return (data as { slug: string }[]).map((region) => region.slug);
    },
    categories: async (slug) => {
      const { data, error } = await publicClient()
        .rpc("region_counts", { p_slug: slug })
        .abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS));
      if (error) throw new Error(error.message);
      if (!Array.isArray(data)) throw new Error("no list");
      return regionCategoryKeys(data as RegionCount[]);
    },
  },
  REMEMBER,
);

function notFoundResponse(request: NextRequest) {
  return NextResponse.rewrite(new URL("/not-found-page", request.url), { status: 404 });
}

export async function proxy(request: NextRequest) {
  const basic = basicAuthConfig(process.env);
  if (basic && !isAuthorized(request.headers.get("authorization"), basic)) {
    return new NextResponse("認証が必要です", {
      status: 401,
      headers: { "WWW-Authenticate": `Basic realm="${SITE.authRealm}", charset="UTF-8"` },
    });
  }
  const canonical = canonicalRedirect(request.nextUrl, siteUrl(), process.env.VERCEL_ENV);
  if (canonical) return NextResponse.redirect(canonical, 308);
  if (isImpossiblePath(request.nextUrl.pathname)) return notFoundResponse(request);
  const detail = detailTarget(request.nextUrl.pathname);
  if (detail && !(await hasPublicRecord(detail))) return notFoundResponse(request);
  const region = regionTarget(request.nextUrl.pathname);
  if (region && !(await hasRegion(region))) return notFoundResponse(request);
  let response = NextResponse.next({ request });
  if (!request.nextUrl.pathname.startsWith("/admin")) return response;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  const open = path.startsWith("/admin/login") || path.startsWith("/admin/auth");
  if (!open && !isAdminClaims(data?.claims as Record<string, unknown> | undefined)) {
    const login = request.nextUrl.clone();
    login.pathname = "/admin/login";
    login.search = "";
    const redirect = NextResponse.redirect(login);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
