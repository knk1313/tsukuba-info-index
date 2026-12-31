"use client";

import type { Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from "react";
import { cx } from "../components/cx";
import { backgroundMissing } from "./pins";
import "./TileMap.css";

const TILES = "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png";
const TILE_CREDIT = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
const MIN_ZOOM = 9;
export const MAX_ZOOM = 17;
export const FRAME_ZOOM = 15;

export interface OpenMap {
  L: typeof import("leaflet");
  map: LeafletMap;
  target: HTMLElement;
}

export function onPress(marker: Marker, name: string, press: () => void, placed?: (pin: HTMLElement) => void) {
  marker.on("click", press);
  marker.on("add", () => {
    const pin = marker.getElement();
    if (!pin) return;
    pin.setAttribute("aria-label", name);
    pin.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      press();
    });
    placed?.(pin);
  });
}

type Status = "waiting" | "ready" | "failed";

export function useTileMap(added: string, open: (opened: OpenMap) => () => void) {
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("waiting");
  const [bare, setBare] = useState(false);
  const opened = useEffectEvent(open);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let map: LeafletMap | null = null;
    let leave: (() => void) | null = null;
    let stopped = false;

    async function start(target: HTMLElement) {
      const [L] = await Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]);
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
      const tiles = L.tileLayer(TILES, { attribution: `${TILE_CREDIT}に${added}`, maxZoom: MAX_ZOOM });
      tiles.on("loading", () => Object.assign(count, { loaded: 0, failed: 0 }));
      tiles.on("tileload", () => (count.loaded += 1));
      tiles.on("tileerror", () => (count.failed += 1));
      tiles.on("load", () => setBare(backgroundMissing(count)));
      tiles.addTo(created);

      leave = opened({ L, map: created, target });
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
      leave?.();
      map?.remove();
      setBare(false);
      setStatus("waiting");
    };
  }, [added]);

  return { box, status, bare };
}

const NOTICES = {
  waiting: "地図を読み込んでいます",
  failed: "地図を読み込めませんでした",
};

interface TileMapProps {
  box: RefObject<HTMLDivElement | null>;
  status: Status;
  bare: boolean;
  label: string;
  className?: string;
  children?: ReactNode;
}

export function TileMap({ box, status, bare, label, className, children }: TileMapProps) {
  return (
    <div className={cx("app__season-map", className)}>
      <div ref={box} className="app__season-canvas" role="region" aria-label={label} />
      {status !== "ready" && <p className="app__season-wait">{NOTICES[status]}</p>}
      {status === "ready" && bare && <p className="app__season-tip is-shown">背景の地図を読み込めませんでした</p>}
      {status === "ready" && !bare && !children && <p className="app__season-tip">2本の指で動かせます</p>}
      {children}
    </div>
  );
}
