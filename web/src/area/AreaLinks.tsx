import { Fragment } from "react";
import { Link } from "../platform/link";

export function AreaLinks({ areas }: { areas: readonly { key: string; name: string; href: string }[] }) {
  return areas.map((area, index) => (
    <Fragment key={area.key}>
      {index > 0 && "、"}
      <Link href={area.href}>{area.name}</Link>
    </Fragment>
  ));
}
