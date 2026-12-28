"use client";

import type { DivIcon, LayerGroup, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { CloseIcon, ExternalIcon } from "@/components";
import { BLOOM_STAGES } from "@/lib/seasons/bloom";
import { flowerSvg } from "@/lib/seasons/flower-marks";
import { backgroundMissing, groupPins } from "@/lib/seasons/pins";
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
const PIN_SIZE = 36;
const PIN_DISTANCE = 34;
const NAMED_FROM_ZOOM = 13;
const FEW_PLACES = 6;
const CARD_SPACE = 230;
const STAGE_ORDER = Object.keys(BLOOM_STAGES) as BloomStage[];

export function PlaceCard({ place, onClose }: { place: MapPlace; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus({ preventScroll: true }), [place.id]);
  return (
    <div
      ref={card}
      className="app__season-card"
      role="group"
      aria-label={place.name}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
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

export function namesShown(zoom: number, places: number): boolean {
  return zoom >= NAMED_FROM_ZOOM || places <= FEW_PLACES;
}

export function pinLook(group: readonly MapPlace[], flower: string, named: boolean, someReported: boolean): { className: string; text: string } {
  const stage = bestStage(group);
  const state = stage ? ` is-${stage}` : someReported ? " is-unreported" : "";
  const small = named && group.length === 1;
  return {
    className: `app__flower app__flower--${flower}${state}${small ? " is-named" : ""}`,
    text: small ? "" : String(group.length),
  };
}

const escaped = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function labelHtml({ name, bloom }: MapPlace): string {
  const state = bloom ? `<span class="app__season-state">${BLOOM_STAGES[bloom.stage].label}</span>` : "";
  return `<span class="app__season-label">${escaped(name)}${state}</span>`;
}

export function pinHtml(group: readonly MapPlace[], named: boolean, flower: string, someReported: boolean): string {
  const { className, text } = pinLook(group, flower, named, someReported);
  const below = text ? `<span class="app__flower-text">${text}</span>` : labelHtml(group[0]);
  return `<span class="${className}"><span class="app__flower-shape">${flowerSvg(flower, text !== "")}</span>${below}</span>`;
}

export function pinName(group: readonly MapPlace[]): string {
  const stage = bestStage(group);
  if (group.length > 1) return `${group.length}か所をまとめた印${stage ? `、いちばん見ごろに近い所は${BLOOM_STAGES[stage].label}` : ""}。押すと近づきます`;
  const [place] = group;
  return place.bloom ? `${place.name}、${place.bloom.text}` : place.name;
}

const NOTICES = {
  waiting: "地図を読み込んでいます",
  failed: "地図を読み込めませんでした",
};

export function SeasonMap({ places, flower, label }: { places: readonly MapPlace[]; flower: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const pinsById = useRef(new Map<string, HTMLElement>());
  const [status, setStatus] = useState<"waiting" | "ready" | "failed">("waiting");
  const [bare, setBare] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = places.find((place) => place.id === selectedId);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let map: LeafletMap | null = null;
    let stopped = false;
    const someReported = places.some((place) => place.bloom);

    async function start(target: HTMLElement) {
      const L = await import("leaflet");
      if (stopped) return;
      const bounds = L.latLngBounds(places.map(({ lat, lng }) => [lat, lng]));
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

      const pins: LayerGroup = L.layerGroup().addTo(created);
      const draw = () => {
        const zoom = created.getZoom();
        const named = namesShown(zoom, places.length);
        const projected = places.map((place) => ({ ...place, ...created.project([place.lat, place.lng], zoom) }));
        pins.clearLayers();
        pinsById.current.clear();
        for (const group of groupPins(projected, zoom >= MAX_ZOOM ? 0 : PIN_DISTANCE)) {
          const icon: DivIcon = L.divIcon({ html: pinHtml(group, named, flower, someReported), className: "app__season-pin", iconSize: [PIN_SIZE, PIN_SIZE] });
          const area = L.latLngBounds(group.map(({ lat, lng }) => [lat, lng]));
          const marker = L.marker(area.getCenter(), { icon, riseOnHover: true });
          const press = () => {
            if (group.length > 1) {
              setSelectedId(null);
              target.focus({ preventScroll: true });
              created.fitBounds(area, { padding: [56, 56], maxZoom: MAX_ZOOM });
              return;
            }
            setSelectedId(group[0].id);
            created.panInside(area.getCenter(), { paddingTopLeft: [24, 24], paddingBottomRight: [24, CARD_SPACE] });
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
      };
      created.on("zoomend", draw);
      created.on("click", () => setSelectedId(null));
      created.fitBounds(bounds, { paddingTopLeft: [28, 48], paddingBottomRight: [28, 40], animate: false });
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
      map?.remove();
      setSelectedId(null);
      setBare(false);
      setStatus("waiting");
    };
  }, [places, flower]);

  const close = () => {
    const pin = selectedId && pinsById.current.get(selectedId);
    setSelectedId(null);
    (pin || box.current)?.focus({ preventScroll: true });
  };

  return (
    <div className="app__season-map">
      <div ref={box} className="app__season-canvas" role="region" aria-label={label} />
      {status !== "ready" && <p className="app__season-wait">{NOTICES[status]}</p>}
      {status === "ready" && bare && <p className="app__season-tip is-shown">背景の地図を読み込めませんでした</p>}
      {status === "ready" && !bare && !selected && <p className="app__season-tip">2本の指で動かせます</p>}
      {selected && <PlaceCard place={selected} onClose={close} />}
    </div>
  );
}
