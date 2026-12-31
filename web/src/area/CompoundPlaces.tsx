import { PlaceCard, type PlaceSummary } from "../components/PlaceCard";

export function CompoundPlaces({ name, places }: { name: string; places: readonly PlaceSummary[] }) {
  if (places.length === 0) return null;
  return (
    <section className="app__detail">
      <h2>{name}の関連ページ</h2>
      <div className="app__event-grid">
        {places.map((place) => (
          <PlaceCard key={place.id} place={place} layout="compact" headingLevel={3} />
        ))}
      </div>
    </section>
  );
}
