import { LookScene } from "./LookScene";
import { SEASON_ART, type SeasonLookSlug } from "./season-scenes";

export interface MountainShapes {
  mountain: string;
  ridges: string;
}

export function SeasonScene({ look, shapes }: { look: { slug: SeasonLookSlug; mountain: string; ridge: string }; shapes: MountainShapes }) {
  return (
    <LookScene art={SEASON_ART[look.slug]}>
      <path d={shapes.mountain} fill={look.mountain} />
      <path d={shapes.ridges} fill={look.ridge} />
    </LookScene>
  );
}
