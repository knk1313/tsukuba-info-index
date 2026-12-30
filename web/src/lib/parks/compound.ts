const PART =
  "(?:総合|多目的|屋内|温水)?(?:野球場|球場|ソフトボール場|サッカー場|フットサル場|テニスコート|テニス場|陸上競技場|競技場|体育館|武道館|弓道場|プール|グラウンド|グランド|運動場|広場|相撲場|ゲートボール場)";
const IN_PARK = new RegExp(`^(.+(?:公園|パーク))(?:\\(?${PART}(?:・${PART})*\\)?)?$`);

export function parkNameOf(name: string): string | null {
  const text = name.normalize("NFKC").replace(/\s/g, "");
  const formalName = /\(([^()]+)\)$/.exec(text)?.[1] ?? "";
  return (IN_PARK.exec(formalName) ?? IN_PARK.exec(text))?.[1] ?? null;
}

function inPark(name: string, park: string): boolean {
  return parkNameOf(name)?.replace(/ヶ/g, "ケ") === park.replace(/ヶ/g, "ケ");
}

interface Place {
  id: string;
  name: string;
  city: string;
}

export interface Compound<F, P> {
  name: string;
  parks: P[];
  facilities: F[];
}

export function compoundOf<F extends { public_id: string; name: string }, P extends { id: string; name: string; city: { slug: string } | null }>(
  place: Place,
  facilities: readonly F[],
  parks: readonly P[],
): Compound<F, P> | null {
  const name = parkNameOf(place.name);
  if (!name) return null;
  const named = parks.filter((park) => park.city?.slug === place.city && inPark(park.name, name));
  if (named.length > 1) return null;
  const compound = {
    name,
    parks: named.filter((park) => park.id !== place.id),
    facilities: facilities.filter((facility) => facility.public_id !== place.id && inPark(facility.name, name)),
  };
  return compound.parks.length + compound.facilities.length > 0 ? compound : null;
}
