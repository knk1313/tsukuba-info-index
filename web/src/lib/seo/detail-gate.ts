const PUBLIC_ID = /^[0-9a-f]{10}$/;

const SECTION_KINDS = { events: "event", facilities: "facility", spots: "spot" } as const;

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
  now: () => number;
}

export function createDetailGate(
  lookup: (id: string) => Promise<string | null>,
  { ttlMs, now }: DetailGateOptions,
): (target: DetailTarget) => Promise<boolean> {
  const found = new Map<string, { kind: string; until: number }>();
  return async ({ kind, id }) => {
    const known = found.get(id);
    if (known && now() < known.until) return known.kind === kind;
    found.delete(id);
    let actual: string | null;
    try {
      actual = await lookup(id);
    } catch {
      return true;
    }
    if (actual === null) return false;
    found.set(id, { kind: actual, until: now() + ttlMs });
    return actual === kind;
  };
}
