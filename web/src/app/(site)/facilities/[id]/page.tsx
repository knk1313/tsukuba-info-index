import type { Metadata } from "next";
import { PlaceDetailPage, placeDetailMetadata } from "../../../_site/PlacePages";
import { PLACE_KINDS } from "@/lib/places";
import { noneBuiltAhead } from "@/lib/search/cache";

const CONFIG = PLACE_KINDS.facility;

export async function generateStaticParams() {
  return noneBuiltAhead();
}

export async function generateMetadata({ params }: PageProps<"/facilities/[id]">): Promise<Metadata> {
  return placeDetailMetadata(CONFIG, params);
}

export default function FacilityPage({ params }: PageProps<"/facilities/[id]">) {
  return <PlaceDetailPage config={CONFIG} params={params} />;
}
