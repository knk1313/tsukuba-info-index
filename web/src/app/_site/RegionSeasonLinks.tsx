import { SEASONS_PATH } from "@/lib/seasons";

export function RegionSeasonLinks({ links }: { links: readonly { label: string; href: string }[] }) {
  return (
    <ul className="app__links">
      {[...links, { label: "季節の催し", href: SEASONS_PATH }].map(({ href, label }) => (
        <li key={href}>
          <a href={href}>{label}</a>
        </li>
      ))}
    </ul>
  );
}
