import { PlaceCard } from "@/components";
import { distanceLabel, toPlaceSummary, type NearbyPlaceRow } from "@/lib/search/mappers";

export function NearbyParks({ parks, heading }: { parks: readonly NearbyPlaceRow[]; heading: string }) {
  if (parks.length === 0) return null;
  return (
    <section className="app__detail">
      <h2>{heading}</h2>
      <div className="app__event-grid">
        {parks.map((row) => (
          <PlaceCard
            key={row.public_id}
            place={{ ...toPlaceSummary(row, row.kind), distance: distanceLabel(row.distance_m) }}
            layout="compact"
            headingLevel={3}
          />
        ))}
      </div>
      <p className="app__note">
        距離は、住所などから求めたおおよその直線距離です。位置の一部は、国土交通省「街区レベル位置参照情報」（2025年）を加工して作成しています。
      </p>
    </section>
  );
}
