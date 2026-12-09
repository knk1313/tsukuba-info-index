import type { Metadata } from "next";
import { RegionListPage, regionListMetadata } from "../../../../_site/RegionPages";

export async function generateMetadata({ params, searchParams }: PageProps<"/areas/[slug]/[kind]">): Promise<Metadata> {
  return regionListMetadata(params, searchParams);
}

export default function AreaKindPage({ params, searchParams }: PageProps<"/areas/[slug]/[kind]">) {
  return <RegionListPage params={params} searchParams={searchParams} />;
}
