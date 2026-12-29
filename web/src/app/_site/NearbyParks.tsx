import { PlaceCard } from "@/components";
import type { NearbyPin, PlacePosition } from "@/lib/parks/nearby";
import { distanceLabel, toPlaceSummary, type NearbyPlaceRow } from "@/lib/search/mappers";
import { NearbyMap } from "./NearbyMap";

const CREDIT = "一部は国土交通省「街区レベル位置参照情報」（2025年）を加工して作成。";

function ParkCard({ row }: { row: NearbyPlaceRow }) {
  return <PlaceCard place={{ ...toPlaceSummary(row, row.kind), distance: distanceLabel(row.distance_m) }} layout="compact" headingLevel={3} />;
}

function NumberedParks({ parks, pins }: { parks: readonly NearbyPlaceRow[]; pins: readonly NearbyPin[] }) {
  const numbers = new Map(pins.map(({ park, number }) => [park.id, number]));
  return (
    <ol className="app__event-grid app__nearby-list">
      {parks.map((row) => (
        <li key={row.public_id}>
          {numbers.has(row.public_id) && (
            <span className="app__nearby-number">
              <span className="bu-entity__sr">地図の</span>
              {numbers.get(row.public_id)}
            </span>
          )}
          <ParkCard row={row} />
        </li>
      ))}
    </ol>
  );
}

export function NearbyParks({ parks, heading, pins = [] }: { parks: readonly NearbyPlaceRow[]; heading: string; pins?: readonly NearbyPin[] }) {
  if (parks.length === 0) return null;
  return (
    <section className="app__detail">
      <h2>{heading}</h2>
      {pins.length > 0 ? (
        <NumberedParks parks={parks} pins={pins} />
      ) : (
        <div className="app__event-grid">
          {parks.map((row) => (
            <ParkCard key={row.public_id} row={row} />
          ))}
        </div>
      )}
      <p className="app__note">
        おおよその直線距離です。位置の一部は、国土交通省「街区レベル位置参照情報」（2025年）を加工して作成しています。
      </p>
    </section>
  );
}

interface AroundProps {
  id: string;
  name: string;
  position: PlacePosition | null;
  parks: readonly NearbyPlaceRow[];
  pins: readonly NearbyPin[];
}

export function Around({ id, name, position, parks, pins }: AroundProps) {
  if (!position) return <NearbyParks parks={parks} heading="近くの公園" />;
  return (
    <>
      <section className="app__detail app__nearby">
        <h2>まわりの地図</h2>
        <NearbyMap key={id} name={name} point={position.point} pins={pins} />
        <p className="app__guide-note">
          印はおおよその位置。
          {parks.length === 0 && position.approximate && CREDIT}
        </p>
      </section>
      <NearbyParks parks={parks} heading="近くの公園" pins={pins} />
    </>
  );
}
