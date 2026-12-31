import type { ReactNode } from "react";
import { AmenityName } from "./Amenity";
import { amenityLabel, amenityLook, type PlaceAmenity } from "./amenities";
import { cx } from "./cx";
import { ClockIcon, MapPinIcon, YenIcon } from "./icons";
import "./PlaceCard.css";

export const PLACE_CARD_LAYOUTS = ["list", "compact"] as const;
export type PlaceCardLayout = (typeof PLACE_CARD_LAYOUTS)[number];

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
  hoursLabel?: string;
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
    { icon: <ClockIcon size={15} />, label: place.hoursLabel ?? "利用時間", value: place.hoursSummary },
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
              {amenities.map((amenity) => (
                <li
                  key={amenity.key}
                  className={cx("bu-place__amenity", `is-${amenityLook(amenity)}`)}
                  title={compact ? amenityLabel(amenity.key, amenity.value) : undefined}
                >
                  <AmenityName amenity={amenity} size={14} iconOnly={compact} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {hoursChart}
      {footer && <div className="bu-place__footer">{footer}</div>}
    </article>
  );
}
