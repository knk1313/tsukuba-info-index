import { SeasonScene as Scene } from "@/area/SeasonScene";
import type { SeasonLook } from "@/lib/seasons/looks";
import type { SeasonLookSlug } from "@/area/season-scenes";
import { MOUNTAIN_SHAPES } from "./mountain";

export function SeasonScene({ look }: { look: SeasonLook & { slug: SeasonLookSlug } }) {
  return <Scene look={look} shapes={MOUNTAIN_SHAPES} />;
}
