import { NotFoundContent as Content } from "@/area/NotFoundContent";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF } from "@/lib/home";
import { NOT_FOUND_LINKS } from "@/site/menu";

export function NotFoundContent() {
  return (
    <Content
      shortcuts={[
        { label: "今週末のイベント", href: WEEKEND_HREF },
        { label: "今週末の子供向けイベント", href: WEEKEND_KIDS_HREF },
      ]}
      links={NOT_FOUND_LINKS}
    />
  );
}
