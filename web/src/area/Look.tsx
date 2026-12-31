import type { ReactNode } from "react";
import "./Look.css";

export interface LookColors {
  sky: string;
  ink: string;
}

const colors = ({ sky, ink }: LookColors) => ({ backgroundColor: sky, color: ink });

export function LookTitle({ look, scene, children }: { look: LookColors; scene: ReactNode; children: ReactNode }) {
  return (
    <div className="app__look app__look--title" style={colors(look)}>
      {children}
      {scene}
    </div>
  );
}

export function LookBand({ look, scene }: { look: LookColors; scene: ReactNode }) {
  return (
    <div className="app__look app__look--band" style={colors(look)}>
      {scene}
    </div>
  );
}
