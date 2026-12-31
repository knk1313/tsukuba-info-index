import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { Breadcrumb, ShortcutLinks } from "@/components";
import { FACILITY_INDEX_LABEL, FACILITY_INDEX_PATH, facilityCities, facilityKindNames, type FacilityCity, type FacilityRow } from "@/lib/facilities";
import { PLACE_KINDS } from "@/lib/places";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { placePath } from "@/lib/search/mappers";
import { listFacilities } from "@/lib/search/repository";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { EmptyState } from "@/area/EmptyState";
import { LinkGroups } from "@/area/LinkGroups";
import { PageSection } from "@/area/Sections";
import "./FacilityIndex.css";

const HEADING = "つくば周辺の公共施設一覧";
const BREADCRUMBS = [
  { label: "ホーム", href: "/" },
  { label: PLACE_KINDS.facility.label, href: PLACE_KINDS.facility.path },
  { label: FACILITY_INDEX_LABEL },
];

export function facilityIndexMetadata(facilities: readonly FacilityRow[]): Metadata {
  const count = facilities.length;
  const kinds = facilityKindNames(facilities);
  return regionMetadata(
    FACILITY_INDEX_PATH,
    `${HEADING}（市町村別）`,
    `つくば市と周辺の市町村の公共施設${count > 0 ? `${count}件` : ""}の一覧。${kinds.length > 0 ? `${kinds.join("、")}を市町村ごとに並べています。` : ""}`,
    count > 0,
  );
}

function CityFacilities({ city }: { city: FacilityCity }) {
  return (
    <PageSection id={city.slug} heading={`${city.name}（${city.count}件）`}>
      <LinkGroups
        groups={city.kinds.map((kind) => ({
          key: kind.slug,
          heading: kind.name,
          list: (
            <ul className="app__name-list">
              {kind.facilities.map((facility) => (
                <li key={facility.public_id}>
                  <a href={placePath("facility", facility.public_id)}>{facility.name}</a>
                </li>
              ))}
            </ul>
          ),
        }))}
      />
    </PageSection>
  );
}

export function FacilityIndexContent({ facilities }: { facilities: readonly FacilityRow[] }) {
  const cities = facilityCities(facilities);
  return (
    <main className="app__main">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, FACILITY_INDEX_PATH)) }} />
      <Breadcrumb items={BREADCRUMBS} />
      <h1 className="app__page-title">{HEADING}</h1>
      {cities.length === 0 && <EmptyState>公共施設はまだありません。</EmptyState>}
      <ShortcutLinks label="市町村" links={cities.map(({ slug, name, count }) => ({ label: `${name} ${count}件`, href: `#${slug}` }))} />
      {cities.map((city) => (
        <CityFacilities key={city.slug} city={city} />
      ))}
    </main>
  );
}

export async function FacilityIndexPage() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  return <FacilityIndexContent facilities={await listFacilities()} />;
}
