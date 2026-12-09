import type { Metadata } from "next";
import { RegionSummaryPage, regionSummaryMetadata } from "../../../_site/RegionPages";

export async function generateMetadata({ params }: PageProps<"/areas/[slug]">): Promise<Metadata> {
  return regionSummaryMetadata(params);
}

export default function AreaPage({ params }: PageProps<"/areas/[slug]">) {
  return <RegionSummaryPage params={params} />;
}
