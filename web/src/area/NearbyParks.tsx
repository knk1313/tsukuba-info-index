import type { ReactNode } from "react";
import { PlaceCard, type PlaceSummary } from "../components";

export interface ListedPark {
  id: string;
  place: PlaceSummary;
  number?: number;
}

function Card({ place }: { place: PlaceSummary }) {
  return <PlaceCard place={place} layout="compact" headingLevel={3} />;
}

export function NearbyParks({ parks, heading, numbered = false }: { parks: readonly ListedPark[]; heading: string; numbered?: boolean }) {
  if (parks.length === 0) return null;
  return (
    <section className="app__detail">
      <h2>{heading}</h2>
      {numbered ? (
        <ol className="app__event-grid app__nearby-list">
          {parks.map(({ id, place, number }) => (
            <li key={id}>
              {number !== undefined && (
                <span className="app__nearby-number">
                  <span className="bu-entity__sr">地図の</span>
                  {number}
                </span>
              )}
              <Card place={place} />
            </li>
          ))}
        </ol>
      ) : (
        <div className="app__event-grid">
          {parks.map(({ id, place }) => (
            <Card key={id} place={place} />
          ))}
        </div>
      )}
      <p className="app__note">
        おおよその直線距離です。位置の一部は、国土交通省「街区レベル位置参照情報」（2025年）を加工して作成しています。
      </p>
    </section>
  );
}

export function AroundPlace({ map, credit }: { map: ReactNode; credit?: string | false }) {
  return (
    <section className="app__detail app__nearby">
      <h2>まわりの地図</h2>
      {map}
      <p className="app__guide-note">
        印はおおよその位置。
        {credit}
      </p>
    </section>
  );
}
