export const PLACE_AMENITIES = ["wifi", "power", "parking", "food", "privateRoom", "playground", "sandbox", "free"] as const;
export type PlaceAmenityKey = (typeof PLACE_AMENITIES)[number];

export const AMENITY_AVAILABILITIES = ["yes", "no", "unknown"] as const;
export type AmenityAvailability = (typeof AMENITY_AVAILABILITIES)[number];

export interface PlaceAmenity {
  key: PlaceAmenityKey;
  value: AmenityAvailability | null;
}

const AMENITY_LABELS: Record<PlaceAmenityKey, Record<AmenityAvailability, string>> = {
  wifi: { yes: "Wi-Fi", no: "Wi-Fiなし", unknown: "Wi-Fi不明" },
  power: { yes: "電源", no: "電源なし", unknown: "電源不明" },
  parking: { yes: "駐車場", no: "駐車場なし", unknown: "駐車場不明" },
  food: { yes: "飲食可", no: "飲食不可", unknown: "飲食不明" },
  privateRoom: { yes: "個室", no: "個室なし", unknown: "個室不明" },
  playground: { yes: "遊具", no: "遊具なし", unknown: "遊具不明" },
  sandbox: { yes: "砂場", no: "砂場なし", unknown: "砂場不明" },
  free: { yes: "無料", no: "有料", unknown: "料金不明" },
};

export function amenityLabel(key: PlaceAmenityKey, value: AmenityAvailability | null): string {
  return AMENITY_LABELS[key][value ?? "unknown"];
}

export function isPaid({ key, value }: PlaceAmenity): boolean {
  return key === "free" && value === "no";
}

export function amenityLook(amenity: PlaceAmenity): AmenityAvailability {
  return isPaid(amenity) ? "yes" : (amenity.value ?? "unknown");
}
