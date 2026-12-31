import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { FacilityIndex } from "@/area/FacilityIndex";
import { FACILITY_INDEX_LABEL, FACILITY_INDEX_PATH, facilityCities, facilityKindNames, type FacilityRow } from "@/lib/facilities";
import { PLACE_KINDS } from "@/lib/places";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { placePath } from "@/lib/search/mappers";
import { listFacilities } from "@/lib/search/repository";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/site";

const HEADING = `${SITE.around}の公共施設一覧`;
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
    `${HEADING}（${SITE.regionWord}別）`,
    `${SITE.covered}の公共施設${count > 0 ? `${count}件` : ""}の一覧。${kinds.length > 0 ? `${kinds.join("、")}を${SITE.regionWord}ごとに並べています。` : ""}`,
    count > 0,
  );
}

export function FacilityIndexContent({ facilities }: { facilities: readonly FacilityRow[] }) {
  const cities = facilityCities(facilities).map(({ kinds, ...city }) => ({
    ...city,
    kinds: kinds.map(({ facilities, ...kind }) => ({ ...kind, facilities: facilities.map(({ public_id, name }) => ({ id: public_id, name, href: placePath("facility", public_id) })) })),
  }));
  return (
    <FacilityIndex title={HEADING} breadcrumbs={BREADCRUMBS} jumpLabel={SITE.regionWord} cities={cities}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, FACILITY_INDEX_PATH)) }} />
    </FacilityIndex>
  );
}

export async function FacilityIndexPage() {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  return <FacilityIndexContent facilities={await listFacilities()} />;
}
