import { NotFoundContent as Content } from "@/area/NotFoundContent";
import { WEEKEND_HREF, WEEKEND_KIDS_HREF } from "@/lib/home";

export function NotFoundContent() {
  return (
    <Content
      shortcuts={[
        { label: "今週末のイベント", href: WEEKEND_HREF },
        { label: "今週末の子供向けイベント", href: WEEKEND_KIDS_HREF },
      ]}
      links={[
        { label: "イベント", href: "/events" },
        { label: "公共施設", href: "/facilities" },
        { label: "公園・スポット", href: "/spots" },
        { label: "作業場所", href: "/workspaces" },
        { label: "地域から探す", href: "/areas" },
      ]}
    />
  );
}
