import type { Metadata } from "next";
import { PlaceListPage, placeListMetadata } from "../../_site/PlacePages";
import { PLACE_KINDS } from "@/lib/places";

const CONFIG = PLACE_KINDS.workspace;

export async function generateMetadata({ searchParams }: PageProps<"/workspaces">): Promise<Metadata> {
  return placeListMetadata(CONFIG, searchParams);
}

export default function WorkspacesPage({ searchParams }: PageProps<"/workspaces">) {
  return <PlaceListPage config={CONFIG} searchParams={searchParams} />;
}
