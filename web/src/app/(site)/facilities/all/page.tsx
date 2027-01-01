import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/area/EmptyState";
import { GoToHash } from "../../../_site/GoToHash";
import { FacilityIndexPage, facilityIndexMetadata } from "../../../_site/FacilityIndex";
import { listFacilities } from "@/lib/search/repository";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return facilityIndexMetadata(await listFacilities());
}

export default function FacilitiesAllPage() {
  return (
    <Suspense
      fallback={
        <main className="app__main">
          <EmptyState>公共施設を読み込んでいます</EmptyState>
        </main>
      }
    >
      <CurrentFacilities />
    </Suspense>
  );
}

async function CurrentFacilities() {
  await connection();
  return (
    <>
      <FacilityIndexPage />
      <GoToHash />
    </>
  );
}
