import { cacheLife } from "next/cache";
import type { ReactNode } from "react";
import { LookBand, LookTitle } from "@/area/Look";
import { seasonLook } from "@/lib/seasons/looks";
import { SeasonScene } from "./SeasonScene";

const LOOK_CACHE_LIFE = { stale: 300, revalidate: 1800, expire: 3600 };

export async function SeasonHero({ children }: { children: ReactNode }) {
  "use cache";
  cacheLife(LOOK_CACHE_LIFE);
  return <SeasonHeroContent now={new Date()}>{children}</SeasonHeroContent>;
}

export function SeasonHeroContent({ now, children }: { now: Date; children: ReactNode }) {
  const look = seasonLook(now);
  return (
    <LookTitle look={look} scene={<SeasonScene look={look} />}>
      {children}
    </LookTitle>
  );
}

export function SeasonBand({ now }: { now: Date }) {
  const look = seasonLook(now);
  return <LookBand look={look} scene={<SeasonScene look={look} />} />;
}
