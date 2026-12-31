export interface MenuItem {
  label: string;
  href: string;
}

export const MENU: readonly MenuItem[] = [
  { label: "イベント", href: "/events" },
  { label: "季節", href: "/seasons" },
  { label: "公共施設", href: "/facilities" },
  { label: "公園・スポット", href: "/spots" },
  { label: "作業場所", href: "/workspaces" },
  { label: "地域", href: "/areas" },
];

export const NOT_FOUND_LINKS: readonly MenuItem[] = [
  { label: "イベント", href: "/events" },
  { label: "公共施設", href: "/facilities" },
  { label: "公園・スポット", href: "/spots" },
  { label: "作業場所", href: "/workspaces" },
  { label: "地域から探す", href: "/areas" },
];
