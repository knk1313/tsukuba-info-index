export const FACILITY_INDEX_PATH = "/facilities/all";
export const FACILITY_INDEX_LABEL = "公共施設の一覧";

interface Group {
  slug: string;
  name: string;
  sort_order: number;
}

export interface FacilityRow {
  public_id: string;
  name: string;
  cities: Group | null;
  categories: Group | null;
}

export interface FacilityKind {
  slug: string;
  name: string;
  facilities: FacilityRow[];
}

export interface FacilityCity {
  slug: string;
  name: string;
  count: number;
  kinds: FacilityKind[];
}

const OTHER: Group = { slug: "_other", name: "そのほか", sort_order: Infinity };

function groupsInOrder(rows: readonly FacilityRow[], groupOf: (row: FacilityRow) => Group | null): { group: Group; rows: FacilityRow[] }[] {
  const groups = new Map<string, { group: Group; rows: FacilityRow[] }>();
  for (const row of rows) {
    const group = groupOf(row) ?? OTHER;
    const known = groups.get(group.slug) ?? { group, rows: [] };
    known.rows.push(row);
    groups.set(group.slug, known);
  }
  return [...groups.values()].sort((a, b) => a.group.sort_order - b.group.sort_order);
}

export function facilityCities(facilities: readonly FacilityRow[]): FacilityCity[] {
  return groupsInOrder(facilities, (row) => row.cities).map(({ group: city, rows }) => ({
    slug: city.slug,
    name: city.name,
    count: rows.length,
    kinds: groupsInOrder(rows, (row) => row.categories).map(({ group: kind, rows: own }) => ({
      slug: kind.slug,
      name: kind.name,
      facilities: own.toSorted((a, b) => a.name.localeCompare(b.name, "ja")),
    })),
  }));
}

export function facilityKindNames(facilities: readonly FacilityRow[]): string[] {
  return groupsInOrder(facilities, (row) => row.categories).flatMap(({ group }) => (group === OTHER ? [] : [group.name]));
}
