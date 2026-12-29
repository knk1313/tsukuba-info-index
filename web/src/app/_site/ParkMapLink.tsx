import Link from "next/link";
import { MapPinIcon } from "@/components";
import { PARK_MAP_LABEL, parkMapHref } from "@/lib/parks/parks";
import "./ParkMapLink.css";

const PIN = "c-4-4.4-6-7.4-6-10.4a6 6 0 0 1 12 0c0 3-2 6-6 10.4z";
const PINS = [
  [196, 32],
  [262, 50],
  [322, 26],
];

export function ParkMapLink({ cities }: { cities: readonly string[] }) {
  return (
    <Link href={parkMapHref(cities.length === 1 ? cities[0] : undefined)} className="app__park-entry">
      <svg className="app__park-entry-art" viewBox="0 0 360 60" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
        <path className="is-park" d="M168 0h52v36h-52zM236 34h50v26h-50zM300 0h60v28h-60zM20 38h70v22H20z" />
        <path className="is-water" d="M142 0q14 18 4 32t8 28h14q-14-16-6-28t-4-32z" />
        <path className="is-road" d="M0 32h360M228 0v60M292 0v60M100 0v60M168 44h192" />
        {PINS.map(([x, y]) => (
          <path key={x} className="is-pin" d={`M${x} ${y}${PIN}M${x - 2} ${y - 10.5}a2 2 0 1 0 4 0a2 2 0 1 0-4 0z`} />
        ))}
      </svg>
      <span className="app__park-entry-label">
        <MapPinIcon size={18} />
        {PARK_MAP_LABEL}
      </span>
    </Link>
  );
}
