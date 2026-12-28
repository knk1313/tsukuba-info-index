import type { Metadata } from "next";
import { FacilityIndexPage, facilityIndexMetadata } from "../../../_site/FacilityIndex";
import { listFacilities } from "@/lib/search/repository";

export async function generateMetadata(): Promise<Metadata> {
  return facilityIndexMetadata(await listFacilities());
}

export default function FacilitiesAllPage() {
  return <FacilityIndexPage />;
}
