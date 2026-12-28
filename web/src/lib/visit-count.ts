const COOKIE = "visit_count";
const MAX_AGE = 400 * 24 * 60 * 60;
const STATE_PAGE = "/count";

export const LEFT_OUT = new RegExp(`(?:^|; )${COOKIE}=off(?:;|$)`);

export function isCounted(cookie: string): boolean {
  return !LEFT_OUT.test(cookie);
}

function pathOnThisSite(to: string | null): string {
  const base = "https://site.invalid";
  if (!to?.startsWith("/") || !URL.canParse(to, base)) return STATE_PAGE;
  const url = new URL(to, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return STATE_PAGE;
  return url.pathname + url.search;
}

function requestedPage(address: string): string | null {
  const { search, searchParams } = new URL(address);
  return search.startsWith("?to=/") ? search.slice("?to=".length) : searchParams.get("to");
}

function isChosenHere(request: Request): boolean {
  return ["none", "same-origin", null].includes(request.headers.get("sec-fetch-site"));
}

export function visitCountResponse(choice: "on" | "off", request: Request): Response {
  const chosen = isChosenHere(request);
  const headers = new Headers({
    Location: chosen ? pathOnThisSite(requestedPage(request.url)) : STATE_PAGE,
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex",
  });
  const [value, maxAge] = choice === "off" ? ["off", MAX_AGE] : ["", 0];
  if (chosen) headers.set("Set-Cookie", `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`);
  return new Response(null, { status: 303, headers });
}
