import type { ReactNode } from "react";
import { amenityLabel, amenityLook, isPaid, type PlaceAmenity, type PlaceAmenityKey } from "./amenities";
import { cx } from "./cx";
import { BucketIcon, CupIcon, DoorIcon, ParkingIcon, PlugIcon, SwingIcon, WifiIcon, YenIcon } from "./icons";
import "./Amenity.css";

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

export function AmenityName({ amenity, size, iconOnly = false }: { amenity: PlaceAmenity; size: number; iconOnly?: boolean }) {
  const AmenityIcon = AMENITY_ICONS[amenity.key];
  const look = amenityLook(amenity);
  return (
    <>
      <span className="bu-amenity__icon">
        <AmenityIcon size={size} />
        {look === "no" && <span className="bu-amenity__slash" aria-hidden="true"></span>}
      </span>
      {look === "unknown" && (
        <span className="bu-amenity__unknown" aria-hidden="true">
          ?
        </span>
      )}
      <span className={iconOnly && !isPaid(amenity) ? "bu-amenity__sr" : undefined}>{amenityLabel(amenity.key, amenity.value)}</span>
    </>
  );
}

export function AmenityTiles({ amenities, className }: { amenities: readonly PlaceAmenity[]; className?: string }) {
  const known = amenities.filter((amenity) => amenityLook(amenity) !== "unknown");
  if (known.length === 0) return null;
  return (
    <ul className={cx("bu-amenities", className)} aria-label="設備と料金">
      {known.map((amenity) => (
        <li key={amenity.key} className={cx("bu-amenities__tile", `is-${amenityLook(amenity)}`)}>
          <AmenityName amenity={amenity} size={28} />
        </li>
      ))}
    </ul>
  );
}
