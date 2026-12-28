import { PlaceCard, type PlaceSummary } from "@/components";
import type { Compound } from "@/lib/parks/compound";
import type { Park } from "@/lib/parks/parks";
import { placePath, toPlaceSummary, type PlaceRow } from "@/lib/search/mappers";

function parkSummary({ id, name, city, address, features }: Park): PlaceSummary {
  return {
    id,
    name,
    href: placePath("spot", id),
    category: "公園",
    municipality: city?.name,
    address,
    amenities: features.map((key) => ({ key, value: "yes" })),
  };
}

export function CompoundPlaces({ compound, listed }: { compound: Compound<PlaceRow, Park> | null; listed: readonly { public_id: string }[] }) {
  if (!compound) return null;
  const parks = compound.parks.filter((park) => !listed.some((row) => row.public_id === park.id));
  const places = [...parks.map(parkSummary), ...compound.facilities.map((row) => toPlaceSummary(row, "facility"))];
  if (places.length === 0) return null;
  return (
    <section className="app__detail">
      <h2>{compound.name}の関連ページ</h2>
      <div className="app__event-grid">
        {places.map((place) => (
          <PlaceCard key={place.id} place={place} layout="compact" headingLevel={3} />
        ))}
      </div>
    </section>
  );
}
