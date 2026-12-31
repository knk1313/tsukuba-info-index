import { SECTIONS } from "../../site/sections";

const PUBLIC_ID = /^[0-9a-f]{10}$/;
const SLUG = /^[a-z0-9-]{1,40}$/;
const SHARE_IMAGE = /^(opengraph|twitter)-image(-[a-z0-9]+)?$/;
export const SHARE_IMAGE_ID = "card";
export const ANY_VERSION = "~any";
const SHARE_IMAGE_VERSION = /^(card|[0-9a-f]{8})$/;
const SECTION_NAMES = new Set(Object.keys(SECTIONS));
const PAGES_BESIDE_DETAILS = new Set(["/spots/map", "/facilities/all"]);

export function isImpossiblePath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  const [section, first, second, third, ...rest] = parts;
  if (SECTION_NAMES.has(section) && first !== undefined) {
    if (!PUBLIC_ID.test(first)) return !PAGES_BESIDE_DETAILS.has(`/${parts.join("/")}`);
    if (second === undefined) return false;
    return rest.length > 0 || !SHARE_IMAGE.test(second) || (third !== undefined && !SHARE_IMAGE_VERSION.test(third));
  }
  if (section === "areas" && first !== undefined) {
    if (rest.length > 0 || !SLUG.test(first)) return true;
    if (second !== undefined && !SECTION_NAMES.has(second)) return true;
    if (third !== undefined && !SLUG.test(third)) return true;
  }
  return false;
}
