"use client";

import type { LayerGroup } from "leaflet";
import { useRef, useState } from "react";
import type { ParkLinks, PlacedMapPark, Point } from "./park";
import { ParkCard } from "./ParkMap";
import { pinLayout } from "./pin-layout";
import { FRAME_ZOOM, MAX_ZOOM, TileMap, onPress, useTileMap } from "./TileMap";
import "./NearbyMap.css";

const CARD_SPACE = 232;

export interface NearbyPin<P extends PlacedMapPark = PlacedMapPark> {
  number: number;
  park: P;
  distance: string;
}

export interface NearbyMapProps<P extends PlacedMapPark = PlacedMapPark> {
  name: string;
  point: Point;
  pins: readonly NearbyPin<P>[];
  linksOf: (park: P) => ParkLinks;
}

const numbers = (group: readonly { number: number }[]) => group.map(({ number }) => number).join("・");

export function nearbyPinName(group: readonly NearbyPin[]): string {
  if (group.length > 1) return `${numbers(group)}、公園${group.length}か所、拡大`;
  const [{ number, park, distance }] = group;
  return `${number} ${park.name}、${distance}`;
}

function element(className: string, text = "", child?: HTMLElement | null): HTMLElement {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  if (child) span.append(child);
  return span;
}

export function NearbyMap<P extends PlacedMapPark>({ name, point, pins, linksOf }: NearbyMapProps<P>) {
  const pinsById = useRef(new Map<string, HTMLElement>());
  const [pressed, setPressed] = useState<string | null>(null);
  const selected = pins.find(({ park }) => park.id === pressed);

  const { box, status, bare } = useTileMap(pins.length > 0 ? "この場所と公園の位置を追記" : "この場所の位置を追記", ({ L, map, target }) => {
    const here = L.latLng(point.lat, point.lng);
    const area = (group: readonly { park: PlacedMapPark }[]) => L.latLngBounds(group.map(({ park }) => [park.point.lat, park.point.lng]));
    const layer: LayerGroup = L.layerGroup().addTo(map);
    const draw = () => {
      const zoom = map.getZoom();
      const projected = pins.map((pin) => {
        const { x, y } = map.project([pin.park.point.lat, pin.park.point.lng], zoom);
        return { ...pin, id: pin.park.id, name: pin.park.name, x, y };
      });
      const { spots, label, named } = pinLayout({ ...map.project(here, zoom), name }, projected, zoom < MAX_ZOOM);
      layer.clearLayers();
      pinsById.current.clear();
      for (const { group, x, y } of spots) {
        const [{ park }] = group;
        const html = element("app__nearby-number", numbers(group), named.has(park.id) ? element("app__season-label", park.name) : null);
        const center = map.unproject([x, y], zoom);
        const marker = L.marker(center, { icon: L.divIcon({ html, className: "app__season-pin", iconSize: [32, 32] }), riseOnHover: true });
        const press = () => {
          if (group.length > 1) {
            setPressed(null);
            target.focus({ preventScroll: true });
            map.fitBounds(area(group), { padding: [56, 56], maxZoom: MAX_ZOOM });
            return;
          }
          setPressed(park.id);
          map.panInside(center, { paddingTopLeft: [24, 24], paddingBottomRight: [24, CARD_SPACE] });
        };
        onPress(marker, nearbyPinName(group), press, (pin) => {
          if (group.length === 1) pinsById.current.set(park.id, pin);
        });
        marker.addTo(layer);
      }
      const html = element("app__nearby-here");
      if (label) html.append(element(`app__season-label is-${label}`, name));
      const mark = L.marker(here, {
        icon: L.divIcon({ html, className: "app__nearby-mark", iconSize: [28, 36], iconAnchor: [14, 36] }),
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
      });
      mark.on("add", () => {
        mark.getElement()?.setAttribute("role", "img");
        mark.getElement()?.setAttribute("aria-label", `${name}（このページの場所）`);
      });
      mark.addTo(layer);
    };
    map.on("zoomend", draw);
    map.on("click", () => setPressed(null));
    map.fitBounds(area(pins).extend(here), { paddingTopLeft: [28, 60], paddingBottomRight: [28, 44], maxZoom: FRAME_ZOOM });
    return () => setPressed(null);
  });

  const close = () => {
    const pin = pressed && pinsById.current.get(pressed);
    setPressed(null);
    (pin || box.current)?.focus({ preventScroll: true });
  };

  return (
    <TileMap box={box} status={status} bare={bare} label={`${name}のまわりの地図`} className="app__park-map app__nearby-map">
      {selected && <ParkCard park={selected.park} beside={selected.distance} {...linksOf(selected.park)} onClose={close} />}
    </TileMap>
  );
}
