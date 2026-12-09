import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminClaims } from "@/lib/admin/claims";
import { basicAuthConfig, isAuthorized } from "@/lib/basic-auth";
import { canonicalRedirect } from "@/lib/seo/canonical-host";
import { isImpossiblePath } from "@/lib/seo/paths";

export async function proxy(request: NextRequest) {
  const basic = basicAuthConfig(process.env);
  if (basic && !isAuthorized(request.headers.get("authorization"), basic)) {
    return new NextResponse("認証が必要です", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="tsukuba-about", charset="UTF-8"' },
    });
  }
  const canonical = canonicalRedirect(request.nextUrl, process.env.SITE_URL, process.env.VERCEL_ENV);
  if (canonical) return NextResponse.redirect(canonical, 308);
  if (isImpossiblePath(request.nextUrl.pathname)) {
    return NextResponse.rewrite(new URL("/not-found-page", request.url), { status: 404 });
  }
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
