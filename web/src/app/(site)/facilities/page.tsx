import type { Metadata } from "next";
import { PlaceListPage, placeListMetadata } from "../../_site/PlacePages";
import { PLACE_KINDS } from "@/lib/places";

const CONFIG = PLACE_KINDS.facility;

export async function generateMetadata({ searchParams }: PageProps<"/facilities">): Promise<Metadata> {
  return placeListMetadata(CONFIG, searchParams);
}

export default function FacilitiesPage({ searchParams }: PageProps<"/facilities">) {
  return <PlaceListPage config={CONFIG} searchParams={searchParams} />;
}
