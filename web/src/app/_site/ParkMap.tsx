"use client";

import type { LatLng, LayerGroup } from "leaflet";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CloseIcon, ExternalIcon } from "@/components";
import { besideEachOther, namesWithRoom, stationBox } from "@/lib/parks/labels";
import type { PlacedPark } from "@/lib/parks/parks";
import type { Point } from "@/lib/parks/point";
import type { Station } from "@/lib/parks/stations";
import { placePath } from "@/lib/search/mappers";
import { groupPins } from "@/lib/seasons/pins";
import { mapUrl } from "./MapLink";
import { ParkFeatures } from "./ParkFeatures";
import "./ParkMap.css";
import { FRAME_ZOOM, MAX_ZOOM, TileMap, onPress, useTileMap } from "./TileMap";

type Frame = readonly { point: Point }[];

const NAMED_FROM_ZOOM = 12;
const PIN_DISTANCE = 30;
const CARD_SPACE = 200;

export function ParkCard({ park, beside = park.city?.name, onClose }: { park: PlacedPark; beside?: string; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus({ preventScroll: true }), [park.id]);
  const directions = mapUrl({ name: park.name, address: park.address, city: park.city?.name ?? null });
  return (
    <div
      ref={card}
      className="app__season-card"
      role="group"
      aria-label={park.name}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <button type="button" className="app__season-close" onClick={onClose} aria-label="閉じる">
        <CloseIcon size={18} />
      </button>
      <p className="app__season-name">
        {park.name}
        {beside && <span>{beside}</span>}
      </p>
      <ParkFeatures features={park.features} />
      {park.approximate && <p className="app__season-marks">印はおおよその位置</p>}
      <p className="app__guide-links">
        <Link href={placePath("spot", park.id)} prefetch={false}>
          くわしく見る
        </Link>
        {directions && (
          <a href={directions} target="_blank" rel="noopener" data-outbound="map">
            行き方（Googleマップ）
            <ExternalIcon size={13} />
            <span className="bu-entity__sr">（新しいタブで開きます）</span>
          </a>
        )}
      </p>
    </div>
  );
}

function pinElement(group: readonly PlacedPark[], named: boolean): HTMLElement {
  const pin = document.createElement("span");
  pin.className = `app__season-dot${group.length > 1 ? " is-group" : ""}`;
  pin.textContent = group.length > 1 ? String(group.length) : "";
  if (named) {
    const name = document.createElement("span");
    name.className = "app__season-label";
    name.textContent = group[0].name;
    pin.append(name);
  }
  return pin;
}

function stationElement({ name }: Station): HTMLElement {
  const mark = document.createElement("span");
  mark.className = "app__park-station";
  const label = document.createElement("span");
  label.textContent = name;
  mark.append(label);
  return mark;
}

export function pinName(group: readonly PlacedPark[]): string {
  return group.length > 1 ? `公園${group.length}か所、拡大` : group[0].name;
}

export function ParkMap({ parks, frame, label, station = null }: { parks: readonly PlacedPark[]; frame: Frame; label: string; station?: Station | null }) {
  const pinsById = useRef(new Map<string, HTMLElement>());
  const latest = useRef({ parks, frame, station });
  const controls = useRef<{ draw: () => void; fit: () => void } | null>(null);
  const left = useRef<{ frame: Frame; center: LatLng; zoom: number } | null>(null);
  const [pressed, setPressed] = useState<{ id: string; among: readonly PlacedPark[] } | null>(null);
  const selected = pressed?.among === parks ? parks.find((park) => park.id === pressed.id) : undefined;

  useEffect(() => {
    Object.assign(latest.current, { parks, station });
    controls.current?.draw();
  }, [parks, station]);

  useEffect(() => {
    latest.current.frame = frame;
    controls.current?.fit();
  }, [frame]);

  const { box, status, bare } = useTileMap("公園の位置を追記", ({ L, map, target }) => {
    const area = (group: Frame) => L.latLngBounds(group.map(({ point }) => [point.lat, point.lng]));
    const pins: LayerGroup = L.layerGroup().addTo(map);
    const draw = () => {
      const { parks: shown, station: from } = latest.current;
      const zoom = map.getZoom();
      const projected = shown.map((park) => ({ ...park, ...map.project([park.point.lat, park.point.lng], zoom) }));
      const groups = groupPins(projected, zoom >= MAX_ZOOM ? 0 : PIN_DISTANCE);
      const spots = besideEachOther(
        groups.map((group) => ({ id: group[0].id, ...map.project(area(group).getCenter(), zoom), name: group.length > 1 ? null : group[0].name, group })),
      );
      const kept = from ? [stationBox({ ...map.project([from.point.lat, from.point.lng], zoom), name: from.name })] : [];
      const named = zoom >= NAMED_FROM_ZOOM ? namesWithRoom(spots, kept) : new Set<string>();
      pins.clearLayers();
      pinsById.current.clear();
      for (const { group, x, y } of spots) {
        const center = map.unproject([x, y], zoom);
        const icon = L.divIcon({ html: pinElement(group, named.has(group[0].id)), className: "app__season-pin", iconSize: [32, 32] });
        const marker = L.marker(center, { icon, riseOnHover: true });
        const press = () => {
          if (group.length > 1) {
            setPressed(null);
            target.focus({ preventScroll: true });
            map.fitBounds(area(group), { padding: [56, 56], maxZoom: MAX_ZOOM });
            return;
          }
          setPressed({ id: group[0].id, among: shown });
          map.panInside(center, { paddingTopLeft: [24, 24], paddingBottomRight: [24, CARD_SPACE] });
        };
        onPress(marker, pinName(group), press, (pin) => {
          if (group.length === 1) pinsById.current.set(group[0].id, pin);
        });
        marker.addTo(pins);
      }
      if (from) {
        const icon = L.divIcon({ html: stationElement(from), className: "app__season-pin", iconSize: [18, 18] });
        L.marker([from.point.lat, from.point.lng], { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(pins);
      }
    };
    const fit = () => {
      setPressed(null);
      map.fitBounds(area(latest.current.frame), { paddingTopLeft: [28, 48], paddingBottomRight: [28, 40], maxZoom: FRAME_ZOOM });
    };
    map.on("zoomend", draw);
    map.on("click", () => setPressed(null));
    if (left.current?.frame === latest.current.frame) map.setView(left.current.center, left.current.zoom);
    else fit();
    controls.current = { draw, fit };
    return () => {
      controls.current = null;
      left.current = { frame: latest.current.frame, center: map.getCenter(), zoom: map.getZoom() };
      setPressed(null);
    };
  });

  const close = () => {
    const pin = selected && pinsById.current.get(selected.id);
    setPressed(null);
    (pin || box.current)?.focus({ preventScroll: true });
  };

  return (
    <TileMap box={box} status={status} bare={bare} label={label} className="app__park-map">
      {selected && <ParkCard park={selected} onClose={close} />}
    </TileMap>
  );
}
