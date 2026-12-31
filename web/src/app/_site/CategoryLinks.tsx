import { Suspense } from "react";
import { CategoryLinks, type CategoryLinksProps } from "@/area/CategoryLinks";
import type { Option } from "@/lib/search/repository";

export { CategoryLinks, type CategoryLinksProps } from "@/area/CategoryLinks";

export async function categoriesWithRecords(categories: Promise<Option[]>, hasRecords: (category: Option) => Promise<boolean>): Promise<Option[]> {
  const all = await categories;
  const shown = await Promise.all(all.map(hasRecords));
  return all.filter((_, index) => shown[index]);
}

export type LaterCategoryLinksProps = Omit<CategoryLinksProps, "categories"> & { load: () => Promise<Option[]> };

export async function LoadedCategoryLinks({ load, ...rest }: LaterCategoryLinksProps) {
  const categories = await load().catch(() => []);
  return <CategoryLinks {...rest} categories={categories} />;
}

export function LaterCategoryLinks(props: LaterCategoryLinksProps) {
  return (
    <Suspense fallback={null}>
      <LoadedCategoryLinks {...props} />
    </Suspense>
  );
}
