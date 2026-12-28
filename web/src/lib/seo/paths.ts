const PUBLIC_ID = /^[0-9a-f]{10}$/;
const SLUG = /^[a-z0-9-]{1,40}$/;
const SHARE_IMAGE = /^(opengraph|twitter)-image(-[a-z0-9]+)?$/;
export const SHARE_IMAGE_ID = "card";
export const ANY_VERSION = "~any";
const SHARE_IMAGE_VERSION = /^(card|[0-9a-f]{8})$/;
const DETAIL_SECTIONS = new Set(["events", "facilities", "spots", "workspaces"]);
const PAGES_BESIDE_DETAILS = new Set(["/spots/map", "/facilities/all"]);
const REGION_KINDS = new Set(["events", "facilities", "spots", "workspaces"]);

export function isImpossiblePath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  const [section, first, second, third, ...rest] = parts;
  if (DETAIL_SECTIONS.has(section) && first !== undefined) {
    if (!PUBLIC_ID.test(first)) return !PAGES_BESIDE_DETAILS.has(`/${parts.join("/")}`);
    if (second === undefined) return false;
    return rest.length > 0 || !SHARE_IMAGE.test(second) || (third !== undefined && !SHARE_IMAGE_VERSION.test(third));
  }
  if (section === "areas" && first !== undefined) {
    if (rest.length > 0 || !SLUG.test(first)) return true;
    if (second !== undefined && !REGION_KINDS.has(second)) return true;
    if (third !== undefined && !SLUG.test(third)) return true;
  }
  return false;
}
