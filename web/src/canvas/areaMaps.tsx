import { CityTiles, type Tile } from "../area/CityTiles";
import { NearbyMap, type NearbyPin } from "../area/NearbyMap";
import { AroundPlace, NearbyParks, type ListedPark } from "../area/NearbyParks";
import type { OpenDay } from "../area/open-week";
import { HoursBands, OpenWeek } from "../area/OpenWeek";
import type { PlacedMapPark } from "../area/park";
import { ParkFeatures } from "../area/ParkFeatures";
import { NearestList, NoMatchingParks, ParkCount, ParkFilters, ParkItems, ParkSection, ParkSelect, PositionNote, type ParkEntry } from "../area/ParkFinder";
import { ParkCard, ParkMap } from "../area/ParkMap";
import { SeasonMapSection } from "../area/SeasonMapSection";
import { PlaceCard, type MapPlace } from "../area/SeasonMap";
import { TileMap } from "../area/TileMap";
import type { CanvasComparison, CanvasGroup } from "./types";

const park = (id: string, name: string, lat: number, lng: number): PlacedMapPark => ({ id, name, city: { name: "青市" }, point: { lat, lng }, approximate: true, features: ["playground", "parking", "free"] });
const parks = [park("a", "中央公園", 36.08, 140.11), park("b", "北の丘公園", 36.09, 140.12), park("c", "川辺の公園", 36.07, 140.09)];
const links = () => ({ href: "#", directions: "https://www.google.com/maps" });
const entries: ParkEntry[] = parks.map(({ id, name, features }) => ({ id, name, features, href: "#" }));
const pins: NearbyPin[] = parks.map((own, index) => ({ number: index + 1, park: own, distance: `約${index + 3}00m` }));
const listed: ListedPark[] = parks.map(({ id, name }, index) => ({ id, number: index + 1, place: { id, name, href: "#", distance: `約${index + 3}00m` } }));
const noop = () => {};

const day: OpenDay = { slots: [{ from: 570, to: 1140 }], closed: false, note: null };
const week: OpenDay[] = [day, { slots: [], closed: true, note: null }, day, day, day, { ...day, note: "第2は休み" }, { slots: [], closed: false, note: null }];

const tile = (slug: string, label: string, row: number, col: number, events: number): Tile => ({ slug, label, row, col, events, total: events + 4, href: "#" });
const tiles = [tile("n", "北町", 1, 2, 24), tile("w", "西町", 2, 1, 3), tile("c", "中央|の町", 2, 2, 55), tile("e", "東町", 2, 3, 0), tile("s", "南町", 3, 2, 12)];

const spot = (id: string, name: string, lat: number, lng: number, stage: "peak" | "opening" | null): MapPlace => ({
  id,
  name,
  city: "青市",
  lat,
  lng,
  marks: null,
  peak: "3月下旬〜4月上旬",
  directions: "https://www.google.com/maps",
  bloom: stage && { stage, text: "咲き始め（3/25の発表）" },
});
const spots = [spot("a", "北の池", 36.08, 140.11, "opening"), spot("b", "南の川", 36.02, 140.05, "peak"), spot("c", "東の丘", 36.1, 140.2, null)];

const one = (id: string, title: string, slots: CanvasComparison["slots"], minSlotWidth = 340): CanvasGroup => ({ id, title, comparisons: [{ id, title, minSlotWidth, slots }] });

export const AREA_MAP_GROUPS: readonly CanvasGroup[] = [
  one("area-tile-map", "地図の枠", [
    { label: "読み込み中", render: () => <div className="cv-map"><TileMap box={{ current: null }} status="waiting" bare={false} label="地図" /></div> },
    { label: "読み込めない", render: () => <div className="cv-map"><TileMap box={{ current: null }} status="failed" bare={false} label="地図" /></div> },
  ]),
  one("area-park-map", "公園の地図", [
    { label: "印と名前", render: () => <div className="cv-map"><ParkMap parks={parks} frame={parks} label="公園の地図" linksOf={links} /></div> },
    { label: "駅つき", render: () => <div className="cv-map"><ParkMap parks={parks} frame={parks} label="公園の地図" linksOf={links} station={{ name: "中央駅", point: { lat: 36.083, lng: 140.105 } }} /></div> },
    { label: "印を押した札", render: () => <ParkCard park={parks[0]} href="#" directions="https://www.google.com/maps" onClose={noop} /> },
  ]),
  one("area-nearby-map", "場所のまわりの地図", [
    { label: "地図と注記", render: () => <div className="cv-map"><AroundPlace map={<NearbyMap name="図書館" point={{ lat: 36.081, lng: 140.108 }} pins={pins} linksOf={links} />} /></div> },
    { label: "番号つきの一覧", render: () => <NearbyParks parks={listed} heading="近くの公園" credit="位置の一部は、出典の資料を加工して作成しています。" numbered /> },
  ]),
  one("area-park-finder", "公園の絞り込みと一覧", [
    {
      label: "絞り込み",
      render: () => (
        <>
          <ParkFilters
            features={["playground", "sandbox", "parking", "free"]}
            pressed={["playground"]}
            onChange={noop}
            selects={
              <ParkSelect label="地区" value={null} onChange={noop}>
                <option value="">すべての地区</option>
              </ParkSelect>
            }
          />
          <ParkCount total={3} unplaced={1} />
          <PositionNote placed credits={["一部は出典の資料を加工して作成。"]} />
        </>
      ),
    },
    {
      label: "一覧",
      render: () => (
        <>
          <ParkSection title="青市（3件）">
            <ParkItems parks={entries} />
          </ParkSection>
          <ParkFeatures features={["sandbox"]} />
        </>
      ),
    },
    {
      label: "近い順と0件",
      render: () => (
        <>
          <NearestList from="中央駅" parks={entries.map((entry) => ({ ...entry, distance: "約400m" }))} />
          <NoMatchingParks onClear={noop} />
        </>
      ),
    },
  ]),
  one("area-season-map", "名所の地図", [
    {
      label: "地図と凡例",
      render: () => (
        <SeasonMapSection
          title="桜開花マップ"
          label="桜の地図"
          flower="sakura"
          places={spots}
          reports={[{ key: "a", spot: "a", place: "北の池", state: "咲き始め", date: "3/25", source: { name: "市の発表", url: "#" } }]}
        />
      ),
    },
    { label: "印を押した札", render: () => <PlaceCard place={spots[0]} onClose={noop} /> },
  ]),
  one("area-open-week", "1週間の開館時間", [
    { label: "週の図", render: () => <OpenWeek week={week} marks={{}} /> },
    {
      label: "帯の図",
      render: () => (
        <HoursBands
          bands={[
            { label: "平日", slots: [{ from: 540, to: 1200 }] },
            { label: "土日", slots: [{ from: 600, to: 1020 }] },
          ]}
        />
      ),
    },
  ]),
  one("area-city-tiles", "地区のタイル図", [
    { label: "1つの図", render: () => <CityTiles groups={[{ key: "all", tiles }]} steps={[1, 10, 20, 50]} legend="これからの催し" north="北" /> },
    {
      label: "見出しつき",
      render: () => (
        <CityTiles
          groups={[{ key: "a", heading: { name: "青市", href: "#" }, tiles }]}
          steps={[1, 10, 20, 50]}
          legend="これからの催し"
          columns={3}
          note="上が北。位置はおおよそです。"
          withTotal
        />
      ),
    },
  ]),
];
