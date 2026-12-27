import { isHttpUrl } from "@/components";

export function sourcesFirst(...buttonUrls: (string | null | undefined)[]): boolean {
  return !buttonUrls.some((url) => isHttpUrl(url));
}
