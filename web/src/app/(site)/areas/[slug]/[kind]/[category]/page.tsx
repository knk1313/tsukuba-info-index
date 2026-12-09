import type { Metadata } from "next";
import { RegionListPage, regionListMetadata } from "../../../../../_site/RegionPages";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/areas/[slug]/[kind]/[category]">): Promise<Metadata> {
  return regionListMetadata(params, searchParams);
}

export default function AreaCategoryPage({ params, searchParams }: PageProps<"/areas/[slug]/[kind]/[category]">) {
  return <RegionListPage params={params} searchParams={searchParams} />;
}
