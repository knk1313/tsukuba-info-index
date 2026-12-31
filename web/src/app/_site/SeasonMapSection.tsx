import type { MapPlace } from "@/area/SeasonMap";
import { SeasonMapSection as SeasonMapSectionView } from "@/area/SeasonMapSection";
import { mapUrl } from "./MapLink";
import { currentBloom, currentReports } from "@/lib/seasons/bloom";
import { SPOT_POSITIONS } from "@/lib/seasons/positions";
import { spotsByCity, type BloomReport, type SeasonGuide } from "@/lib/seasons";

const monthDay = (date: string) => date.split("-").slice(1).map(Number).join("/");
const withVariety = ({ words, variety }: BloomReport, more = "") => {
  const detail = [variety, more].filter(Boolean).join("、");
  return detail ? `${words}（${detail}）` : words;
};

export function mapPlaces(guide: SeasonGuide, reports: readonly BloomReport[], now: Date): MapPlace[] {
  return spotsByCity(guide).flatMap((city) =>
    city.spots.map((spot) => {
      const { lat, lng, marks } = SPOT_POSITIONS[spot.id];
      const bloom = currentBloom(reports, spot.id, now);
      return {
        id: spot.id,
        name: spot.name,
        city: city.name,
        lat,
        lng,
        marks: marks ?? null,
        peak: spot.facts.find((fact) => fact.term === "見ごろ")?.value ?? null,
        directions: mapUrl({ name: spot.name, address: spot.address, city: city.name }),
        bloom: bloom && { stage: bloom.stage, text: withVariety(bloom, `${monthDay(bloom.date)}の発表`) },
      };
    }),
  );
}

export function SeasonMapSection({ guide, reports, now }: { guide: SeasonGuide; reports: readonly BloomReport[]; now: Date }) {
  const places = mapPlaces(guide, reports, now);
  const names = new Map(places.map((place) => [place.id, place.name]));
  const current = currentReports(reports, now);
  return (
    <SeasonMapSectionView
      title={current.length > 0 ? `${guide.flower}開花マップ` : `${guide.flower}の名所マップ`}
      label={`${guide.linkLabel}の地図`}
      flower={guide.slug}
      places={places}
      reports={current.map((row) => ({
        key: `${row.spot}-${row.variety ?? ""}`,
        spot: row.spot,
        place: names.get(row.spot),
        state: withVariety(row),
        date: monthDay(row.date),
        source: row.source,
      }))}
    />
  );
}
