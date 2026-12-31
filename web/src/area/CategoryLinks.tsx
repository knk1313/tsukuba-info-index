import { ShortcutLinks } from "../components/ShortcutLinks";

export interface CategoryLinksProps {
  path: string;
  label: string;
  categories: readonly { slug: string; name: string }[];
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
