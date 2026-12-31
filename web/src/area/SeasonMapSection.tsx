import { DataTable, ExternalIcon } from "../components";
import { BLOOM_STAGES } from "./bloom-stages";
import { flowerSvg } from "./flower-marks";
import { SeasonMap, type MapPlace } from "./SeasonMap";

export interface ReportRow {
  key: string;
  spot: string;
  place: string | undefined;
  state: string;
  date: string;
  source: { name: string; url: string };
}

interface SeasonMapSectionProps {
  title: string;
  label: string;
  flower: string;
  places: readonly MapPlace[];
  reports: readonly ReportRow[];
}

export function SeasonMapSection({ title, label, flower, places, reports }: SeasonMapSectionProps) {
  const stages = Object.entries(BLOOM_STAGES).filter(([stage]) => places.some((place) => place.bloom?.stage === stage));
  return (
    <section id="map" className="app__detail">
      <h2>{title}</h2>
      <SeasonMap places={places} flower={flower} label={label} />
      {stages.length > 0 && (
        <ul className="app__season-legend">
          {stages.map(([stage, { label: words }]) => (
            <li key={stage}>
              <span className={`app__flower app__flower--${flower} is-${stage} is-named`} aria-hidden="true">
                <span className="app__flower-shape" dangerouslySetInnerHTML={{ __html: flowerSvg(flower, false) }} />
              </span>
              {words}
            </li>
          ))}
        </ul>
      )}
      <p className="app__guide-note">
        印はおおよその位置です。
        {reports.length > 0 && "白い花の場所は、この7日間に咲き具合の発表がありません。"}
      </p>
      {reports.length > 0 && (
        <DataTable
          caption="いまの咲き具合"
          layout="table"
          rows={[...reports]}
          rowKey={(row) => row.key}
          columns={[
            { key: "spot", header: "場所", cell: (row) => <a className="app__guide-jump" href={`#${row.spot}`}>{row.place}</a> },
            { key: "state", header: "咲き具合", cell: (row) => row.state },
            {
              key: "date",
              header: "発表",
              cell: (row) => (
                <a className="app__guide-jump" href={row.source.url} target="_blank" rel="noopener" data-outbound="official">
                  {row.date}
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
