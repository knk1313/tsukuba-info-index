import { SiteHeader as Header } from "@/area/SiteHeader";
import { SiteNav } from "./SiteNav";
import { SiteSearch } from "./SiteSearch";

export function SiteHeader() {
  return (
    <Header name="つくばについて">
      <SiteNav />
      <SiteSearch />
    </Header>
  );
}
