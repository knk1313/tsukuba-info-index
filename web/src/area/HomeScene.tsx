import { LookScene } from "./LookScene";
import { HOME_ART, type HomeLookSlug } from "./home-scenes";

export interface HarbourShapes {
  skyline: string;
  bridge: string;
  windows: string;
  cables: string;
  wheel: string;
}

const SEA = "M0 204h1032v36H0z";

export function HomeScene({ look, shapes }: { look: { slug: HomeLookSlug; mountain: string; ridge: string }; shapes: HarbourShapes }) {
  return (
    <LookScene art={HOME_ART[look.slug]}>
      <path d={SEA} fill={look.ridge} />
      <path d={`${shapes.skyline}${shapes.bridge}`} fill={look.mountain} />
      <path d={shapes.windows} fill={look.ridge} />
      <path d={shapes.cables} fill="none" stroke={look.mountain} strokeWidth="2" />
      <path d={shapes.wheel} fill="none" stroke={look.mountain} strokeWidth="2.5" />
    </LookScene>
  );
}
