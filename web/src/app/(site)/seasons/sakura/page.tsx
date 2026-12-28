import type { Metadata } from "next";
import { SeasonPage, seasonMetadata } from "../../../_site/SeasonPage";

export async function generateMetadata(): Promise<Metadata> {
  return seasonMetadata("sakura");
}

export default function SakuraPage() {
  return <SeasonPage slug="sakura" />;
}
