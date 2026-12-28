import { cacheLife } from "next/cache";
import type { ReactNode } from "react";
import { seasonLook, type SeasonLook } from "@/lib/seasons/looks";
import { SeasonScene } from "./SeasonScene";
import "./SeasonLook.css";

const LOOK_CACHE_LIFE = { stale: 300, revalidate: 1800, expire: 3600 };

const colors = ({ sky, ink }: SeasonLook) => ({ backgroundColor: sky, color: ink });

export async function SeasonHero({ children }: { children: ReactNode }) {
  "use cache";
  cacheLife(LOOK_CACHE_LIFE);
  return <SeasonHeroContent now={new Date()}>{children}</SeasonHeroContent>;
}

export function SeasonHeroContent({ now, children }: { now: Date; children: ReactNode }) {
  const look = seasonLook(now);
  return (
    <div className="app__look app__look--title" style={colors(look)}>
      {children}
      <SeasonScene look={look} />
    </div>
  );
}

export function SeasonBand({ now }: { now: Date }) {
  const look = seasonLook(now);
  return (
    <div className="app__look app__look--band" style={colors(look)}>
      <SeasonScene look={look} />
    </div>
  );
}
