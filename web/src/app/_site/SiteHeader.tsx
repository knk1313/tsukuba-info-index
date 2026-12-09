import Link from "next/link";
import { SiteNav } from "./SiteNav";
import { SiteSearch } from "./SiteSearch";

export function SiteHeader() {
  return (
    <header className="app__header">
      <Link className="app__logo" href="/">
        つくばについて
      </Link>
      <SiteNav />
      <SiteSearch />
    </header>
  );
}
