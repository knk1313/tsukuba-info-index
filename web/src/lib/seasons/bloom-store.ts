import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "../search/cache";
import { publicClient } from "../supabase";
import { BLOOM_STAGES, firstCurrentDay } from "./bloom";
import { BLOOM_REPORTS } from "./bloom-reports";
import type { BloomReport, BloomStage, SeasonGuide } from "./types";

export interface BloomReportRow {
  spot: string;
  variety: string | null;
  observed_on: string;
  stage: string;
  words: string;
  source_url: string;
  sources: { name: string } | null;
}

export function toBloomReports(rows: readonly BloomReportRow[], guide: Pick<SeasonGuide, "spots">): BloomReport[] {
  const spots = new Set(guide.spots.map((spot) => spot.id));
  return rows.flatMap(({ spot, variety, observed_on, stage, words, source_url, sources }) =>
    spots.has(spot) && Object.hasOwn(BLOOM_STAGES, stage) && sources
      ? [{ spot, date: observed_on, stage: stage as BloomStage, words, ...(variety && { variety }), source: { name: sources.name, url: source_url } }]
      : [],
  );
}

async function savedReports(guide: string, since: string): Promise<BloomReportRow[]> {
  "use cache: remote";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const { data, error } = await publicClient()
    .from("bloom_reports")
    .select("spot, variety, observed_on, stage, words, source_url, sources(name)")
    .eq("guide", guide)
    .is("withdrawn_at", null)
    .gte("observed_on", since)
    .order("observed_on");
  if (error) throw new Error(`bloom_reports: ${error.message}`);
  return (data ?? []) as unknown as BloomReportRow[];
}

export async function loadBloomReports(
  guide: Pick<SeasonGuide, "slug" | "spots">,
  now: Date,
  read: (guide: string, since: string) => Promise<BloomReportRow[]> = savedReports,
): Promise<BloomReport[]> {
  const byHand = BLOOM_REPORTS[guide.slug] ?? [];
  try {
    return [...toBloomReports(await read(guide.slug, firstCurrentDay(now)), guide), ...byHand];
  } catch (error) {
    unstable_rethrow(error);
    console.error("咲き具合を読めませんでした", error);
    return [...byHand];
  }
}
