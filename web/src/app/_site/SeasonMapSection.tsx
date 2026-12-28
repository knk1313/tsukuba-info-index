import { DataTable, ExternalIcon } from "@/components";
import { SeasonMap, type MapPlace } from "./SeasonMap";
import { mapUrl } from "./MapLink";
import { BLOOM_STAGES, currentBloom, currentReports } from "@/lib/seasons/bloom";
import { flowerSvg } from "@/lib/seasons/flower-marks";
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
  const stages = Object.entries(BLOOM_STAGES).filter(([stage]) => places.some((place) => place.bloom?.stage === stage));
  return (
    <section id="map" className="app__detail">
      <h2>{current.length > 0 ? `${guide.flower}開花マップ` : `${guide.flower}の名所マップ`}</h2>
      <SeasonMap places={places} flower={guide.slug} label={`${guide.linkLabel}の地図`} />
      {stages.length > 0 && (
        <ul className="app__season-legend">
          {stages.map(([stage, { mark, label }]) => (
            <li key={stage}>
              <span className={`app__flower app__flower--${guide.slug} is-${stage}`} aria-hidden="true">
                <span className="app__flower-shape" dangerouslySetInnerHTML={{ __html: flowerSvg(guide.slug, true) }} />
                <span className="app__flower-text">{mark}</span>
              </span>
              {label}
            </li>
          ))}
        </ul>
      )}
      <p className="app__guide-note">
        印はおおよその位置です。
        {current.length > 0 && "色のない場所は、この7日間に咲き具合の発表がありません。"}
      </p>
      {current.length > 0 && (
        <DataTable
          caption="いまの咲き具合"
          layout="table"
          rows={current}
          rowKey={(row) => `${row.spot}-${row.variety ?? ""}`}
          columns={[
            { key: "spot", header: "場所", cell: (row) => <a className="app__guide-jump" href={`#${row.spot}`}>{names.get(row.spot)}</a> },
            { key: "state", header: "咲き具合", cell: (row) => withVariety(row) },
            {
              key: "date",
              header: "発表",
              cell: (row) => (
                <a className="app__guide-jump" href={row.source.url} target="_blank" rel="noopener" data-outbound="official">
                  {monthDay(row.date)}
                  <span className="bu-entity__sr">の{row.source.name}（新しいタブで開きます）</span>
                  <ExternalIcon size={13} />
                </a>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}
