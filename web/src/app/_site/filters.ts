import type { FilterGroup } from "@/components";
import { PLACE_AMENITY_FILTERS } from "@/lib/search/params";
import type { PlaceKindConfig } from "@/lib/places";
import type { CityOption, Option } from "@/lib/search/repository";
import { shortRegionName } from "@/lib/regions";
import { SITE } from "@/site";

function cityGroups(cities: readonly CityOption[]): FilterGroup[] {
  const wardsOf = (slug: string) => cities.filter(({ parent }) => parent?.slug === slug);
  const parents = new Map(cities.flatMap(({ parent }) => (parent ? [[parent.slug, parent] as const] : [])));
  const alone = cities.filter(({ slug, parent }) => !parent && !parents.has(slug));
  const option = ({ slug, name }: Option, parentName?: string) => ({ value: slug, label: shortRegionName(name, parentName) });
  return [
    ...[...parents.values()].map((city): FilterGroup => ({
      type: "checkbox",
      name: "city",
      label: city.name,
      paired: true,
      options: [{ value: city.slug, label: `${city.name}のすべて` }, ...wardsOf(city.slug).map((ward) => option(ward, city.name))],
    })),
    ...(alone.length > 0 ? [{ type: "checkbox", name: "city", label: SITE.regionWord, options: alone.map((city) => option(city)) } satisfies FilterGroup] : []),
  ];
}

export function eventFilterGroups(cities: CityOption[], categories: Option[]): FilterGroup[] {
  return [
    {
      type: "datePreset",
      name: "date",
      label: "開催日",
      anyLabel: "指定しない",
      options: [
        { value: "today", label: "今日" },
        { value: "weekend", label: "今週末" },
        { value: "month", label: "今月" },
      ],
    },
    ...cityGroups(cities),
    { type: "checkbox", name: "category", label: "種類", options: categories.map((c) => ({ value: c.slug, label: c.name })) },
    {
      type: "radio",
      name: "fee",
      label: "料金",
      anyLabel: "指定しない",
      options: [
        { value: "free", label: "無料" },
        { value: "paid", label: "有料" },
      ],
    },
  ];
}

export function unknownAmenityNote(config: PlaceKindConfig, amenities: readonly string[]): string | null {
  const labels = PLACE_AMENITY_FILTERS.filter((a) => amenities.includes(a.value)).map((a) => `「${a.label.replace(/あり$|できる$/, "")}」`);
  return labels.length ? `${labels.join("")}の情報がない${config.label}は、結果に含めていません。` : null;
}

export function placeFilterGroups(cities: CityOption[], categories: Option[], config: PlaceKindConfig): FilterGroup[] {
  const groups: FilterGroup[] = [
    ...cityGroups(cities),
    { type: "checkbox", name: "category", label: "種類", options: categories.map((c) => ({ value: c.slug, label: c.name })) },
    {
      type: "checkbox",
      name: "amenity",
      label: "設備",
      options: PLACE_AMENITY_FILTERS.filter((a) => config.amenityFilters.includes(a.value)).map((a) => ({
        value: a.value,
        label: a.label,
      })),
    },
  ];
  if (config.feeFilter) {
    groups.push({
      type: "radio",
      name: "fee",
      label: "料金",
      anyLabel: "指定しない",
      options: [
        { value: "free", label: "無料" },
        { value: "paid", label: "有料" },
      ],
    });
  }
  return groups;
}
