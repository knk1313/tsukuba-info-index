import type { Metadata } from "next";
import { ParkMapPage, parkMapMetadata } from "../../../_site/ParkMapPage";
import { listParks } from "@/lib/search/repository";

export async function generateMetadata(): Promise<Metadata> {
  return parkMapMetadata((await listParks()).length);
}

export default function SpotsMapPage() {
  return <ParkMapPage />;
}
