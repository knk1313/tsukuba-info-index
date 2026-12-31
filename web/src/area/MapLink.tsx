import { ExternalIcon } from "../components/icons";
import "./MapLink.css";

const NAMES_A_CITY = /^(?:東京都|北海道|(?:京都|大阪)府|.{2,3}県|[^\d０-９]{1,6}?[市村区](?!\d))/;
const NOT_ONE_PLACE = /各所|各地|各会場|オンライン|市内全域/;

export interface Destination {
  name: string | null;
  address: string | null;
  city: string | null;
}

export function mapUrl({ name, address, city }: Destination): string | null {
  const where = address?.trim();
  if (!where || NOT_ONE_PLACE.test(`${name ?? ""}${where}`)) return null;
  if (!name?.trim() && !/[\d０-９一二三四五六七八九十]/.test(where)) return null;
  const query = [name?.trim(), city && !where.includes(city) && !NAMES_A_CITY.test(where) ? `${city}${where}` : where].filter(Boolean).join(" ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function MapLink({ named = false, ...destination }: Destination & { named?: boolean }) {
  const href = mapUrl(destination);
  if (!href) return null;
  return (
    <a className="app__map-link" href={href} target="_blank" rel="noopener" data-outbound="map">
      {named && <span className="bu-entity__sr">{destination.name}を</span>}
      地図で見る
      <ExternalIcon size={13} />
      <span className="bu-entity__sr">（新しいタブで開きます）</span>
    </a>
  );
}
