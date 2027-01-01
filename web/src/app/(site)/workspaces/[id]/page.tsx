import type { Metadata } from "next";
import { PlaceDetailPage, placeDetailMetadata } from "../../../_site/PlacePages";
import { PLACE_KINDS } from "@/lib/places";
import { noneBuiltAhead } from "@/lib/search/cache";

const CONFIG = PLACE_KINDS.workspace;

export async function generateStaticParams() {
  return noneBuiltAhead();
}

export async function generateMetadata({ params }: PageProps<"/workspaces/[id]">): Promise<Metadata> {
  return placeDetailMetadata(CONFIG, params);
}

export default function WorkspacePage({ params }: PageProps<"/workspaces/[id]">) {
  return <PlaceDetailPage config={CONFIG} params={params} />;
}
