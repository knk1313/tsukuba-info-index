"use client";

import type { DivIcon, LayerGroup, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { CloseIcon, ExternalIcon } from "@/components";
import { BLOOM_STAGES } from "@/lib/seasons/bloom";
import { groupPins } from "@/lib/seasons/pins";
import type { BloomStage } from "@/lib/seasons/types";

export interface MapPlace {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  marks: string | null;
  peak: string | null;
  directions: string | null;
  bloom: { stage: BloomStage; text: string } | null;
}

const TILES = "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png";
const CREDIT = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>に名所の位置を追記';
const MIN_ZOOM = 9;
const MAX_ZOOM = 17;
const PIN_DISTANCE = 30;
const NAMED_FROM_ZOOM = 14;
const FEW_PLACES = 6;
const CARD_SPACE = 230;
const STAGE_ORDER = Object.keys(BLOOM_STAGES) as BloomStage[];

export function PlaceCard({ place, onClose }: { place: MapPlace; onClose: () => void }) {
  return (
    <div className="app__season-card" role="status">
      <button type="button" className="app__season-close" onClick={onClose} aria-label="閉じる">
        <CloseIcon size={18} />
      </button>
      <p className="app__season-name">
        {place.name}
        <span>{place.city}</span>
      </p>
      {place.bloom && <p className="app__season-bloom">{place.bloom.text}</p>}
      {place.peak && <p>見ごろ {place.peak}</p>}
      {place.marks && <p className="app__season-marks">印の位置は{place.marks}</p>}
      <p className="app__guide-links">
        <a href={`#${place.id}`}>くわしく見る</a>
        {place.directions && (
          <a href={place.directions} target="_blank" rel="noopener" data-outbound="map">
            Googleマップで行き方を見る
            <ExternalIcon size={13} />
            <span className="bu-entity__sr">（新しいタブで開きます）</span>
          </a>
        )}
      </p>
    </div>
  );
}

function bestStage(group: readonly MapPlace[]): BloomStage | null {
  return STAGE_ORDER.find((stage) => group.some((place) => place.bloom?.stage === stage)) ?? null;
}

function pinElement(group: readonly MapPlace[], named: boolean): HTMLElement {
  const pin = document.createElement("span");
  const stage = bestStage(group);
  pin.className = `app__season-dot${stage ? ` is-${stage}` : ""}${group.length > 1 ? " is-group" : ""}`;
  pin.textContent = group.length > 1 ? String(group.length) : stage ? BLOOM_STAGES[stage].mark : "";
  if (named && group.length === 1) {
    const name = document.createElement("span");
    name.className = "app__season-label";
    name.textContent = group[0].name;
    pin.append(name);
  }
  return pin;
}

function pinName(group: readonly MapPlace[]): string {
  if (group.length > 1) return `${group.length}か所をまとめた印。押すと近づきます`;
  const [place] = group;
  return place.bloom ? `${place.name}、${place.bloom.text}` : place.name;
}

export function SeasonMap({ places, label }: { places: readonly MapPlace[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [selected, setSelected] = useState<MapPlace | null>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let map: LeafletMap | null = null;
    let stopped = false;

    async function start(target: HTMLElement) {
      const L = await import("leaflet");
      if (stopped) return;
      const bounds = L.latLngBounds(places.map(({ lat, lng }) => [lat, lng]));
      const created = L.map(target, {
        scrollWheelZoom: false,
        dragging: !window.matchMedia("(pointer: coarse)").matches,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        zoomControl: false,
      });
      map = created;
      target.style.fontFamily = "inherit";
      created.attributionControl.setPrefix(false);
      L.control.zoom({ zoomInTitle: "地図を拡大する", zoomOutTitle: "地図を縮小する" }).addTo(created);
      const tiles = L.tileLayer(TILES, { attribution: CREDIT, maxZoom: MAX_ZOOM });
      tiles.on("tileerror", () => setTilesFailed(true));
      tiles.on("tileload", () => setTilesFailed(false));
      tiles.addTo(created);
      const pins: LayerGroup = L.layerGroup().addTo(created);

      const draw = () => {
        const zoom = created.getZoom();
        const named = zoom >= NAMED_FROM_ZOOM || places.length <= FEW_PLACES;
        const projected = places.map((place) => ({ ...place, ...created.project([place.lat, place.lng], zoom) }));
        pins.clearLayers();
        for (const group of groupPins(projected, zoom >= MAX_ZOOM ? 0 : PIN_DISTANCE)) {
          const icon: DivIcon = L.divIcon({ html: pinElement(group, named), className: "app__season-pin", iconSize: [32, 32] });
          const area = L.latLngBounds(group.map(({ lat, lng }) => [lat, lng]));
          const marker = L.marker(area.getCenter(), { icon, riseOnHover: true });
          marker.on("add", () => marker.getElement()?.setAttribute("aria-label", pinName(group)));
          marker.on("click", () => {
            if (group.length > 1) created.fitBounds(area, { padding: [56, 56], maxZoom: MAX_ZOOM });
            else {
              setSelected(places.find((place) => place.id === group[0].id) ?? null);
              created.panInside(area.getCenter(), { paddingTopLeft: [24, 24], paddingBottomRight: [24, CARD_SPACE] });
            }
          });
          marker.addTo(pins);
        }
      };
      created.on("zoomend", draw);
      created.on("click", () => setSelected(null));
      created.fitBounds(bounds, { paddingTopLeft: [28, 48], paddingBottomRight: [28, 40], animate: false });
      setReady(true);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void start(element);
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      stopped = true;
      observer.disconnect();
      map?.remove();
    };
  }, [places]);

  return (
    <div className={`app__season-map${places.some((place) => place.bloom) ? "" : " is-plain"}`}>
      <div ref={box} className="app__season-canvas" role="region" aria-label={label} />
      {!ready && <p className="app__season-wait">地図を読み込んでいます。場所の一覧は下にもあります。</p>}
      {tilesFailed && <p className="app__season-failed">背景の地図を読み込めませんでした。場所の一覧は下にもあります。</p>}
      {ready && !selected && !tilesFailed && <p className="app__season-hint">2本の指で動かせます</p>}
      {selected && <PlaceCard place={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
