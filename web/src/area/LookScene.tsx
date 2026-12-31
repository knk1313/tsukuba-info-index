import type { ReactNode } from "react";

export const SCENE = { width: 1032, height: 240, frontTop: 120, wideLeft: 770 };

export interface SceneArt {
  sky?: ReactNode;
  behind?: ReactNode;
  front: ReactNode;
  wide?: ReactNode;
}

export function LookScene({ art, children }: { art: SceneArt; children: ReactNode }) {
  const { width, height, frontTop, wideLeft } = SCENE;
  const { sky, behind, front, wide } = art;
  const low = { x: 0, y: frontTop, width, height: height - frontTop, viewBox: `0 ${frontTop} ${width} ${height - frontTop}` };
  return (
    <svg className="app__look-scene" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {sky}
      {behind && <svg {...low}>{behind}</svg>}
      {children}
      <svg {...low}>{front}</svg>
      {wide && (
        <svg className="app__look-wide" x={wideLeft} y={0} width={width - wideLeft} height={height} viewBox={`${wideLeft} 0 ${width - wideLeft} ${height}`}>
          {wide}
        </svg>
      )}
    </svg>
  );
}
