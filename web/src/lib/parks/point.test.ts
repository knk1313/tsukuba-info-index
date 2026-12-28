import { describe, expect, it } from "vitest";
import { readPoint } from "./point";

const DOIHO = "0101000020E610000045F5D6C056826140C009850838084240";
const point = { lat: 36.06421, lng: 140.07309 };

function ewkb({ little = true, type = 0x20000001, srid = 4326 as number | null, values = [140.07309, 36.06421] } = {}): string {
  const view = new DataView(new ArrayBuffer(5 + (srid === null ? 0 : 4) + values.length * 8));
  view.setUint8(0, little ? 1 : 0);
  view.setUint32(1, type, little);
  if (srid !== null) view.setUint32(5, srid, little);
  values.forEach((value, i) => view.setFloat64(5 + (srid === null ? 0 : 4) + i * 8, value, little));
  return Array.from(new Uint8Array(view.buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

describe("readPoint", () => {
  it("reads the hexadecimal EWKB in which the API returns a geography, longitude first, in either case of letters", () => {
    expect(readPoint(DOIHO)).toEqual(point);
    expect(readPoint(DOIHO.toLowerCase())).toEqual(point);
  });

  it("reads a value without a coordinate system as degrees, and one whose bytes run the other way", () => {
    expect(readPoint(ewkb({ type: 1, srid: null }))).toEqual(point);
    expect(readPoint(ewkb({ little: false }))).toEqual(point);
  });

  it("reads a GeoJSON point too, since a newer database may return one", () => {
    expect(readPoint({ type: "Point", coordinates: [140.07309, 36.06421] })).toEqual(point);
  });

  it("gives no position for an empty value, so the place leaves the map and nothing is guessed", () => {
    for (const value of [null, undefined, "", {}]) expect(readPoint(value)).toBeNull();
  });

  it("gives no position for a broken value instead of failing the whole page", () => {
    const broken = [DOIHO.slice(0, -2), `${DOIHO}00`, "0101", "not a position", "zz".repeat(25), `02${DOIHO.slice(2)}`, 36.06];
    for (const value of broken) expect(readPoint(value), String(value)).toBeNull();
    for (const coordinates of [[], [140.07309], ["140", "36"], null]) expect(readPoint({ type: "Point", coordinates })).toBeNull();
  });

  it("gives no position for a shape other than a flat point, or for metres of another coordinate system read as degrees", () => {
    expect(readPoint(ewkb({ type: 0x20000003 }))).toBeNull();
    expect(readPoint(ewkb({ type: 0xa0000001, values: [140.07309, 36.06421, 25] }))).toBeNull();
    expect(readPoint(ewkb({ srid: 3857 }))).toBeNull();
    expect(readPoint({ type: "Polygon", coordinates: [140.07309, 36.06421] })).toBeNull();
  });

  it("gives no position for an empty point, which is stored as not-a-number, or for one off the globe, as when latitude and longitude are swapped", () => {
    expect(readPoint(ewkb({ values: [NaN, NaN] }))).toBeNull();
    expect(readPoint(ewkb({ values: [36.06421, 140.07309] }))).toBeNull();
  });
});
