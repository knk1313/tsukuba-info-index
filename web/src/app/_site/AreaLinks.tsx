import Link from "next/link";
import { Fragment } from "react";
import { regionPath } from "@/lib/regions";

export function AreaLinks({ areas, segment }: { areas: readonly { slug: string; name: string }[]; segment: string }) {
  return areas.map((area, index) => (
    <Fragment key={area.slug}>
      {index > 0 && "、"}
      <Link href={regionPath(area.slug, segment)}>{area.name}</Link>
    </Fragment>
  ));
}
