import type { Metadata } from "next";
import { SeasonPage, seasonMetadata } from "../../../_site/SeasonPage";

export async function generateMetadata(): Promise<Metadata> {
  return seasonMetadata("ume");
}

export default function UmePage() {
  return <SeasonPage slug="ume" />;
}
