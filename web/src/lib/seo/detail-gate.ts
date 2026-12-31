import { SECTIONS, type SectionKind } from "@/site/sections";

const PUBLIC_ID = /^[0-9a-f]{10}$/;

export interface DetailTarget {
  kind: SectionKind;
  id: string;
}

export function detailTarget(pathname: string): DetailTarget | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  const [section, id] = parts;
  if (!Object.hasOwn(SECTIONS, section) || !PUBLIC_ID.test(id)) return null;
  return { kind: SECTIONS[section as keyof typeof SECTIONS], id };
}

export interface DetailGateOptions {
  ttlMs: number;
  failureCooldownMs: number;
  now: () => number;
}

export function createDetailGate(
  lookup: (id: string) => Promise<string | null>,
  { ttlMs, failureCooldownMs, now }: DetailGateOptions,
): (target: DetailTarget) => Promise<boolean> {
  const found = new Map<string, { kind: string; until: number }>();
  let skipLookupUntil = 0;
  return async ({ kind, id }) => {
    const known = found.get(id);
    if (known && now() < known.until) return known.kind === kind;
    const fallback = known ? known.kind === kind : true;
    if (now() < skipLookupUntil) return fallback;
    let actual: string | null;
    try {
      actual = await lookup(id);
    } catch {
      skipLookupUntil = now() + failureCooldownMs;
      return fallback;
    }
    if (actual === null) {
      found.delete(id);
      return false;
    }
    found.set(id, { kind: actual, until: now() + ttlMs });
    return actual === kind;
  };
}
