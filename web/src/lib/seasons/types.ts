export interface SeasonLink {
  name: string;
  url: string;
}

export interface SeasonSource {
  name: string;
  url: string | null;
}

export interface SeasonFact {
  term: string;
  value: string;
}

export interface SeasonPeriod {
  startsOn: string;
  endsOn: string;
}

export interface Festival {
  name: string;
  place: string;
  next: SeasonPeriod | null;
  last: SeasonPeriod;
  official: SeasonLink;
  facts: readonly SeasonFact[];
}

export interface SeasonSpot {
  id: string;
  name: string;
  city: string;
  address: string | null;
  lead: string;
  facts: readonly SeasonFact[];
  official: SeasonLink;
  sources: readonly SeasonSource[];
  detail?: string;
}

export interface SpotPosition {
  lat: number;
  lng: number;
  marks?: string;
}

export type BloomStage = "bud" | "opening" | "peak" | "falling" | "over";

export interface BloomReport {
  spot: string;
  date: string;
  stage: BloomStage;
  words: string;
  variety?: string;
  source: SeasonLink;
}

export interface BloomRow {
  label: string;
  when: string;
  where: string;
}

export interface BloomTable {
  first?: boolean;
  heading: string;
  note: string;
  columns: { label: string; when: string; where: string };
  rows: readonly BloomRow[];
  source: SeasonLink;
}

export interface SeasonGuide {
  slug: string;
  flower: string;
  linkLabel: string;
  blooms: { text: string; from: string; to: string };
  heading: { withFestival: string | null; plain: string };
  title: { withFestival: string | null; plain: string };
  description: string;
  lead: string;
  promoted: { from: string; to: string };
  eventWords: readonly string[];
  festivals: readonly Festival[];
  tables: readonly BloomTable[];
  spots: readonly SeasonSpot[];
  checkedAt: string;
}
