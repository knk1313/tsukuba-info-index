import type { ReactNode } from "react";
import { cx } from "./cx";
import { BucketIcon, ClockIcon, CupIcon, DoorIcon, MapPinIcon, ParkingIcon, PlugIcon, SwingIcon, WifiIcon, YenIcon } from "./icons";
import "./PlaceCard.css";

export const PLACE_CARD_LAYOUTS = ["list", "compact"] as const;
export type PlaceCardLayout = (typeof PLACE_CARD_LAYOUTS)[number];

export const PLACE_AMENITIES = ["wifi", "power", "parking", "food", "privateRoom", "playground", "sandbox", "free"] as const;
export type PlaceAmenityKey = (typeof PLACE_AMENITIES)[number];

export const AMENITY_AVAILABILITIES = ["yes", "no", "unknown"] as const;
export type AmenityAvailability = (typeof AMENITY_AVAILABILITIES)[number];

export interface PlaceAmenity {
  key: PlaceAmenityKey;
  value: AmenityAvailability | null;
}

export interface PlaceSummary {
  id: string;
  name: string;
  href: string;
  category?: string | null;
  municipality?: string | null;
  area?: string | null;
  distance?: string | null;
  address?: string | null;
  hoursSummary?: string | null;
  feeSummary?: string | null;
  amenities?: readonly PlaceAmenity[];
}

export interface PlaceCardProps {
  place: PlaceSummary;
  layout?: PlaceCardLayout;
  headingLevel?: 2 | 3 | 4;
  hoursChart?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

const AMENITY_LABELS: Record<PlaceAmenityKey, Record<AmenityAvailability, string>> = {
  wifi: { yes: "Wi-Fi", no: "Wi-Fiなし", unknown: "Wi-Fi不明" },
  power: { yes: "電源", no: "電源なし", unknown: "電源不明" },
  parking: { yes: "駐車場", no: "駐車場なし", unknown: "駐車場不明" },
  food: { yes: "飲食可", no: "飲食不可", unknown: "飲食不明" },
  privateRoom: { yes: "個室", no: "個室なし", unknown: "個室不明" },
  playground: { yes: "遊具", no: "遊具なし", unknown: "遊具不明" },
  sandbox: { yes: "砂場", no: "砂場なし", unknown: "砂場不明" },
  free: { yes: "無料", no: "有料", unknown: "料金不明" },
};

export const AMENITY_ICONS: Record<PlaceAmenityKey, (props: { size: number }) => ReactNode> = {
  wifi: WifiIcon,
  power: PlugIcon,
  parking: ParkingIcon,
  food: CupIcon,
  privateRoom: DoorIcon,
  playground: SwingIcon,
  sandbox: BucketIcon,
  free: YenIcon,
};

export function amenityLabel(key: PlaceAmenityKey, value: AmenityAvailability | null): string {
  return AMENITY_LABELS[key][value ?? "unknown"];
}

function PlaceRow({ icon, label, value }: { icon: ReactNode; label: string; value?: string | null }) {
  if (!value)
    return (
      <div className="bu-place__row" aria-hidden="true">
        <dt></dt>
        <dd></dd>
      </div>
    );
  return (
    <div className="bu-place__row">
      <dt>
        {icon}
        <span className="bu-place__sr">{label}</span>
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

export function PlaceCard({ place, layout = "list", headingLevel = 3, hoursChart, footer, className }: PlaceCardProps) {
  const Heading = `h${headingLevel}` as const;
  const compact = layout === "compact";
  const area = [place.municipality, place.area].filter(Boolean).join(" ");
  const amenities = place.amenities ?? [];
  const rows = [
    { icon: <MapPinIcon size={15} />, label: "住所", value: place.address },
    { icon: <ClockIcon size={15} />, label: "営業時間", value: place.hoursSummary },
    ...(compact ? [] : [{ icon: <YenIcon size={15} />, label: "料金", value: place.feeSummary }]),
  ].filter((row) => !compact || row.value);

  return (
    <article className={cx("bu-place", `bu-place--${layout}`, className)}>
      <div className="bu-place__top">
        {place.category && <span className="bu-place__category">{place.category}</span>}
        {area && <span className="bu-place__area">{area}</span>}
        {place.distance && <span className="bu-place__distance">{place.distance}</span>}
      </div>
      <Heading className="bu-place__title">
        <a href={place.href}>{place.name}</a>
      </Heading>
      {rows.length > 0 && (
        <dl className="bu-place__meta">
          {rows.map((row) => (
            <PlaceRow key={row.label} {...row} />
          ))}
        </dl>
      )}
      {(!compact || amenities.length > 0) && (
        <div className="bu-place__amenity-slot">
          {amenities.length > 0 && (
            <ul className={cx("bu-place__amenities", compact && "bu-place__amenities--icons")} aria-label="設備">
              {amenities.map(({ key, value }) => {
                const state = value ?? "unknown";
                const label = amenityLabel(key, state);
                const AmenityIcon = AMENITY_ICONS[key];
                return (
                  <li key={key} className={cx("bu-place__amenity", `is-${state}`)} title={compact ? label : undefined}>
                    <span className="bu-place__icon">
                      <AmenityIcon size={14} />
                      {state === "no" && <span className="bu-place__slash" aria-hidden="true"></span>}
                    </span>
                    {state === "unknown" && (
                      <span className="bu-place__unknown" aria-hidden="true">
                        ?
                      </span>
                    )}
                    {compact ? <span className="bu-place__sr">{label}</span> : <span>{label}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {hoursChart}
      {footer && <div className="bu-place__footer">{footer}</div>}
    </article>
  );
}
