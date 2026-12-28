import type { SeasonLook } from "@/lib/seasons/looks";
import { SEASON_ART, type SeasonArt } from "./season-scenes";

export const SCENE = { width: 1032, height: 240, frontTop: 120, wideLeft: 770 };

const MOUNTAIN =
  "M318 226L349 214 370 205 391 202 412 201 433 194 464 179 485 170 505 155 526 144 547 133 560 126 570 132 580 138 596 135 610 129 622 124 632 129 641 135 661 139 693 146 724 156 745 163 755 163 776 170 797 177 828 170 859 164 880 163 911 150 932 139 953 146 975 145 994 147 1032 158V240H318z";
const RIDGES = "M560 126L570 132 580 138 590 154 582 172 598 192 592 226H540L552 190 542 166 556 146zM622 124L632 129 641 135 661 139 693 146 724 156 745 163 716 172 700 190 716 226H634L644 194 630 170 636 148z";

export function SeasonScene({ look }: { look: SeasonLook & { slug: keyof typeof SEASON_ART } }) {
  const { width, height, frontTop, wideLeft } = SCENE;
  const { sky, behind, front, wide }: SeasonArt = SEASON_ART[look.slug];
  const low = { x: 0, y: frontTop, width, height: height - frontTop, viewBox: `0 ${frontTop} ${width} ${height - frontTop}` };
  return (
    <svg className="app__look-scene" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {sky}
      {behind && <svg {...low}>{behind}</svg>}
      <path d={MOUNTAIN} fill={look.mountain} />
      <path d={RIDGES} fill={look.ridge} />
      <svg {...low}>{front}</svg>
      {wide && (
        <svg className="app__look-wide" x={wideLeft} y={0} width={width - wideLeft} height={height} viewBox={`${wideLeft} 0 ${width - wideLeft} ${height}`}>
          {wide}
        </svg>
      )}
    </svg>
  );
}
