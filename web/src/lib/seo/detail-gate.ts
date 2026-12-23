const PUBLIC_ID = /^[0-9a-f]{10}$/;

const SECTION_KINDS = { events: "event", facilities: "facility", spots: "spot", workspaces: "workspace" } as const;

export type DetailKind = (typeof SECTION_KINDS)[keyof typeof SECTION_KINDS];

export interface DetailTarget {
  kind: DetailKind;
  id: string;
}

export function detailTarget(pathname: string): DetailTarget | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  const [section, id] = parts;
  if (!Object.hasOwn(SECTION_KINDS, section) || !PUBLIC_ID.test(id)) return null;
  return { kind: SECTION_KINDS[section as keyof typeof SECTION_KINDS], id };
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
