import { Suspense } from "react";
import { ShortcutLinks } from "@/components";
import type { Option } from "@/lib/search/repository";

export async function categoriesWithRecords(categories: Promise<Option[]>, hasRecords: (category: Option) => Promise<boolean>): Promise<Option[]> {
  const all = await categories;
  const shown = await Promise.all(all.map(hasRecords));
  return all.filter((_, index) => shown[index]);
}

export interface CategoryLinksProps {
  path: string;
  label: string;
  categories: readonly Option[];
  current: readonly string[];
}

export function CategoryLinks({ path, label, categories, current }: CategoryLinksProps) {
  const links = categories.filter((c) => !current.includes(c.slug)).map((c) => ({ label: c.name, href: `${path}?category=${c.slug}` }));
  if (links.length === 0) return null;
  return (
    <section className="app__detail">
      <h2>種類から探す</h2>
      <ShortcutLinks label={`${label}の種類`} links={links} />
    </section>
  );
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
