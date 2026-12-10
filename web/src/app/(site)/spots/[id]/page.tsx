import type { Metadata } from "next";
import { PlaceDetailPage, placeDetailMetadata, placeStaticParams } from "../../../_site/PlacePages";
import { PLACE_KINDS } from "@/lib/places";

const CONFIG = PLACE_KINDS.spot;

export async function generateStaticParams() {
  return placeStaticParams(CONFIG.kind);
}

export async function generateMetadata({ params }: PageProps<"/spots/[id]">): Promise<Metadata> {
  return placeDetailMetadata(CONFIG, params);
}

export default function SpotPage({ params }: PageProps<"/spots/[id]">) {
  return <PlaceDetailPage config={CONFIG} params={params} />;
}
