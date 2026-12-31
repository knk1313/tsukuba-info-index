export type ParkFeature = "playground" | "sandbox" | "parking" | "free";

export interface Point {
  lat: number;
  lng: number;
}

export interface MapPark {
  id: string;
  name: string;
  city: { name: string } | null;
  point: Point | null;
  approximate: boolean;
  features: readonly ParkFeature[];
}

export type PlacedMapPark = MapPark & { point: Point };

export interface Station {
  name: string;
  point: Point;
}

export interface ParkLinks {
  href: string;
  directions: string | null;
}
