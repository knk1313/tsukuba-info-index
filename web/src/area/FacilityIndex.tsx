import type { ReactNode } from "react";
import { Breadcrumb, type BreadcrumbProps } from "../components/Breadcrumb";
import { ShortcutLinks } from "../components/ShortcutLinks";
import "./FacilityIndex.css";

export interface FacilityIndexCity {
  slug: string;
  name: string;
  count: number;
  kinds: readonly { slug: string; name: string; facilities: readonly { id: string; name: string; href: string }[] }[];
}

export interface FacilityIndexProps {
  title: string;
  breadcrumbs: BreadcrumbProps["items"];
  jumpLabel: string;
  cities: readonly FacilityIndexCity[];
  children?: ReactNode;
}

function CityFacilities({ city }: { city: FacilityIndexCity }) {
  return (
    <section id={city.slug} className="app__section">
      <div className="app__section-head">
        <h2>{`${city.name}（${city.count}件）`}</h2>
      </div>
      <div className="app__link-groups">
        {city.kinds.map((kind) => (
          <div key={kind.slug}>
            <h3 className="app__link-heading">{kind.name}</h3>
            <ul className="app__name-list">
              {kind.facilities.map((facility) => (
                <li key={facility.id}>
                  <a href={facility.href}>{facility.name}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FacilityIndex({ title, breadcrumbs, jumpLabel, cities, children }: FacilityIndexProps) {
  return (
    <main className="app__main">
      {children}
      <Breadcrumb items={breadcrumbs} />
      <h1 className="app__page-title">{title}</h1>
      {cities.length === 0 && <p className="app__empty">公共施設はまだありません。</p>}
      <ShortcutLinks label={jumpLabel} links={cities.map(({ slug, name, count }) => ({ label: `${name} ${count}件`, href: `#${slug}` }))} />
      {cities.map((city) => (
        <CityFacilities key={city.slug} city={city} />
      ))}
    </main>
  );
}
