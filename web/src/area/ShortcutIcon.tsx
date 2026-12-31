import { AreaMapIcon, BalloonIcon, BookIcon, CalendarIcon, ChildHouseIcon, CommunityIcon, FlowerIcon, MapPinIcon, SakuraIcon, TreeIcon, UmeIcon, WeekendIcon } from "../components/icons";

const ICONS = {
  areaMap: AreaMapIcon,
  balloon: BalloonIcon,
  book: BookIcon,
  calendar: CalendarIcon,
  childHouse: ChildHouseIcon,
  community: CommunityIcon,
  flower: FlowerIcon,
  mapPin: MapPinIcon,
  sakura: SakuraIcon,
  tree: TreeIcon,
  ume: UmeIcon,
  weekend: WeekendIcon,
};

export type ShortcutIconName = keyof typeof ICONS;

export function ShortcutIcon({ name }: { name: ShortcutIconName }) {
  const Icon = ICONS[name];
  return <Icon size={24} />;
}
