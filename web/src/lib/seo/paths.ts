const PUBLIC_ID = /^[0-9a-f]{10}$/;
const SLUG = /^[a-z0-9-]{1,40}$/;
const DETAIL_SECTIONS = new Set(["events", "facilities", "spots", "workspaces"]);
const REGION_KINDS = new Set(["events", "facilities", "spots"]);

export function isImpossiblePath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  const [section, first, second, third, ...rest] = parts;
  if (DETAIL_SECTIONS.has(section) && first !== undefined) {
    return parts.length > 2 || !PUBLIC_ID.test(first);
  }
  if (section === "areas" && first !== undefined) {
    if (rest.length > 0 || !SLUG.test(first)) return true;
    if (second !== undefined && !REGION_KINDS.has(second)) return true;
    if (third !== undefined && !SLUG.test(third)) return true;
  }
  return false;
}
