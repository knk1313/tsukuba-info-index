import type { Metadata } from "next";
import { RegionIndexPage, regionIndexMetadata } from "../../_site/RegionPages";

export async function generateMetadata(): Promise<Metadata> {
  return regionIndexMetadata();
}

export default function AreasPage() {
  return <RegionIndexPage />;
}
