"use client";

import type { LatLng, LayerGroup, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CloseIcon, ExternalIcon } from "@/components";
import { besideEachOther, namesWithRoom, stationBox } from "@/lib/parks/labels";
import type { Park } from "@/lib/parks/parks";
import type { Point } from "@/lib/parks/point";
import type { Station } from "@/lib/parks/stations";
import { placePath } from "@/lib/search/mappers";
import { backgroundMissing, groupPins } from "@/lib/seasons/pins";
import { mapUrl } from "./MapLink";
import { ParkFeatures } from "./ParkFeatures";

export type PlacedPark = Park & { point: Point };
type Frame = readonly { point: Point }[];

const TILES = "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png";
const CREDIT = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>に公園の位置を追記';
const MIN_ZOOM = 9;
const MAX_ZOOM = 17;
const FRAME_ZOOM = 15;
const NAMED_FROM_ZOOM = 12;
const PIN_DISTANCE = 30;
const CARD_SPACE = 200;

export function ParkCard({ park, onClose }: { park: PlacedPark; onClose: () => void }) {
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
        {park.city && <span>{park.city.name}</span>}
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

const NOTICES = {
  waiting: "地図を読み込んでいます",
  failed: "地図を読み込めませんでした",
};

export function ParkMap({ parks, frame, label, station = null }: { parks: readonly PlacedPark[]; frame: Frame; label: string; station?: Station | null }) {
  const box = useRef<HTMLDivElement>(null);
  const pinsById = useRef(new Map<string, HTMLElement>());
  const latest = useRef({ parks, frame, station });
  const controls = useRef<{ draw: () => void; fit: () => void } | null>(null);
  const left = useRef<{ frame: Frame; center: LatLng; zoom: number } | null>(null);
  const [status, setStatus] = useState<"waiting" | "ready" | "failed">("waiting");
  const [bare, setBare] = useState(false);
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

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const view = latest.current;
    let map: LeafletMap | null = null;
    let stopped = false;

    async function start(target: HTMLElement) {
      const L = await import("leaflet");
      if (stopped) return;
      const created = L.map(target, {
        scrollWheelZoom: false,
        dragging: !window.matchMedia("(any-pointer: coarse)").matches,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        zoomControl: false,
      });
      map = created;
      target.style.fontFamily = "inherit";
      created.attributionControl.setPrefix(false);
      L.control.zoom({ zoomInTitle: "地図を拡大する", zoomOutTitle: "地図を縮小する" }).addTo(created);

      const count = { loaded: 0, failed: 0 };
      const tiles = L.tileLayer(TILES, { attribution: CREDIT, maxZoom: MAX_ZOOM });
      tiles.on("loading", () => Object.assign(count, { loaded: 0, failed: 0 }));
      tiles.on("tileload", () => (count.loaded += 1));
      tiles.on("tileerror", () => (count.failed += 1));
      tiles.on("load", () => setBare(backgroundMissing(count)));
      tiles.addTo(created);

      const area = (group: Frame) => L.latLngBounds(group.map(({ point }) => [point.lat, point.lng]));
      const pins: LayerGroup = L.layerGroup().addTo(created);
      const draw = () => {
        const { parks: shown, station: from } = latest.current;
        const zoom = created.getZoom();
        const projected = shown.map((park) => ({ ...park, ...created.project([park.point.lat, park.point.lng], zoom) }));
        const groups = groupPins(projected, zoom >= MAX_ZOOM ? 0 : PIN_DISTANCE);
        const spots = besideEachOther(
          groups.map((group) => ({ id: group[0].id, ...created.project(area(group).getCenter(), zoom), name: group.length > 1 ? null : group[0].name, group })),
        );
        const kept = from ? [stationBox({ ...created.project([from.point.lat, from.point.lng], zoom), name: from.name })] : [];
        const named = zoom >= NAMED_FROM_ZOOM ? namesWithRoom(spots, kept) : new Set<string>();
        pins.clearLayers();
        pinsById.current.clear();
        for (const { group, x, y } of spots) {
          const center = created.unproject([x, y], zoom);
          const icon = L.divIcon({ html: pinElement(group, named.has(group[0].id)), className: "app__season-pin", iconSize: [32, 32] });
          const marker = L.marker(center, { icon, riseOnHover: true });
          const press = () => {
            if (group.length > 1) {
              setPressed(null);
              target.focus({ preventScroll: true });
              created.fitBounds(area(group), { padding: [56, 56], maxZoom: MAX_ZOOM });
              return;
            }
            setPressed({ id: group[0].id, among: shown });
            created.panInside(center, { paddingTopLeft: [24, 24], paddingBottomRight: [24, CARD_SPACE] });
          };
          marker.on("click", press);
          marker.on("add", () => {
            const pin = marker.getElement();
            if (!pin) return;
            pin.setAttribute("aria-label", pinName(group));
            pin.addEventListener("keydown", (event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              press();
            });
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
        created.fitBounds(area(latest.current.frame), { paddingTopLeft: [28, 48], paddingBottomRight: [28, 40], maxZoom: FRAME_ZOOM });
      };
      created.on("zoomend", draw);
      created.on("click", () => setPressed(null));
      if (left.current?.frame === latest.current.frame) created.setView(left.current.center, left.current.zoom);
      else fit();
      controls.current = { draw, fit };
      setStatus("ready");
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        start(element).catch(() => {
          if (!stopped) setStatus("failed");
        });
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      stopped = true;
      observer.disconnect();
      controls.current = null;
      if (map) left.current = { frame: view.frame, center: map.getCenter(), zoom: map.getZoom() };
      map?.remove();
      setPressed(null);
      setBare(false);
      setStatus("waiting");
    };
  }, []);

  const close = () => {
    const pin = selected && pinsById.current.get(selected.id);
    setPressed(null);
    (pin || box.current)?.focus({ preventScroll: true });
  };

  return (
    <div className="app__season-map app__park-map">
      <div ref={box} className="app__season-canvas" role="region" aria-label={label} />
      {status !== "ready" && <p className="app__season-wait">{NOTICES[status]}</p>}
      {status === "ready" && bare && <p className="app__season-tip is-shown">背景の地図を読み込めませんでした</p>}
      {status === "ready" && !bare && !selected && <p className="app__season-tip">2本の指で動かせます</p>}
      {selected && <ParkCard park={selected} onClose={close} />}
    </div>
  );
}
