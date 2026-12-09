import type { Metadata } from "next";
import { PlaceListPage, placeListMetadata } from "../../_site/PlacePages";
import { PLACE_KINDS } from "@/lib/places";

const CONFIG = PLACE_KINDS.spot;

export async function generateMetadata({ searchParams }: PageProps<"/spots">): Promise<Metadata> {
  return placeListMetadata(CONFIG, searchParams);
}

export default function SpotsPage({ searchParams }: PageProps<"/spots">) {
  return <PlaceListPage config={CONFIG} searchParams={searchParams} />;
}
