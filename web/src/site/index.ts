import type { SiteConfig } from "./config";

export const SITE: SiteConfig = {
  name: "つくばについて",
  ownUrl: "https://tsukuba-about.com",
  defaultUrl: "http://localhost:3000",
  authRealm: "tsukuba-about",
  prefecture: "茨城県",
  schema: "public",
  around: "つくば周辺",
  covered: "つくば市と周辺の市町村",
  calendarCovered: "つくば市、土浦市、守谷市など周辺の市町村",
  calendarLongHeading: "長期の展示など",
  regionWord: "市町村",
  regionGroupsNote: "つくば市と周辺の市町村、研究学園やつくば駅周辺などのエリアごとに、イベント、公共施設、公園をまとめています。",
  noEventsNote: "",
  facilityKinds: "図書館、公民館、体育館、児童館、文化施設",
  facilityExamples: "図書館や公民館などの公共施設",
  mapPages: "梅と桜の名所、公園マップ、公共施設、公園・スポット、作業場所",
  mapThings: "名所、公園、施設",
  description: "つくば市と土浦市、守谷市など周辺の市町村のイベント、図書館や公民館などの公共施設、公園を、出典と最終確認日時つきで探せます。",
  homeHeading: ["つくば周辺の", "イベント・", "公共施設・", "公園を探す"],
  amenityFilters: {
    facility: ["wifi", "power", "parking", "food_allowed"],
    spot: ["playground", "sandbox", "parking"],
    workspace: ["wifi", "power", "food_allowed", "private_room"],
  },
  feeFilter: { facility: false, spot: true, workspace: true },
};
