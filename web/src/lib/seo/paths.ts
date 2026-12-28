const PUBLIC_ID = /^[0-9a-f]{10}$/;
const SLUG = /^[a-z0-9-]{1,40}$/;
const SHARE_IMAGE = /^(opengraph|twitter)-image(-[a-z0-9]+)?$/;
const DETAIL_SECTIONS = new Set(["events", "facilities", "spots", "workspaces"]);
const PAGES_BESIDE_DETAILS = new Set(["/spots/map"]);
const REGION_KINDS = new Set(["events", "facilities", "spots", "workspaces"]);

export function isImpossiblePath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  const [section, first, second, third, ...rest] = parts;
  if (DETAIL_SECTIONS.has(section) && first !== undefined) {
    if (!PUBLIC_ID.test(first)) return !PAGES_BESIDE_DETAILS.has(`/${parts.join("/")}`);
    return parts.length > 3 || (second !== undefined && !SHARE_IMAGE.test(second));
  }
  if (section === "areas" && first !== undefined) {
    if (rest.length > 0 || !SLUG.test(first)) return true;
    if (second !== undefined && !REGION_KINDS.has(second)) return true;
    if (third !== undefined && !SLUG.test(third)) return true;
  }
  return false;
}
