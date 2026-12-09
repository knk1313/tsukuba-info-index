import Link from "next/link";
import { SiteSearch } from "./SiteSearch";

export function SiteHeader() {
  return (
    <header className="app__header">
      <Link className="app__logo" href="/">
        つくばについて
      </Link>
      <Link className="app__nav" href="/events">
        イベント
      </Link>
      <Link className="app__nav" href="/facilities">
        公共施設
      </Link>
      <Link className="app__nav" href="/spots">
        公園・スポット
      </Link>
      <Link className="app__nav" href="/areas">
        地域
      </Link>
      <SiteSearch />
    </header>
  );
}
