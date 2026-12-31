import { SiteHeader as Header } from "@/area/SiteHeader";
import { SITE } from "@/site";
import { SiteNav } from "./SiteNav";
import { SiteSearch } from "./SiteSearch";

export function SiteHeader() {
  return (
    <Header name={SITE.name}>
      <SiteNav />
      <SiteSearch />
    </Header>
  );
}
